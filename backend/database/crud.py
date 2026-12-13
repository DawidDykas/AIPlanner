"""Database CRUD operations for tasks."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, func, select

from database.connection import get_session
from database.models import Task, TaskProfile
from schemas.task import TaskCreate, TaskStatus, TaskUpdate


async def create_task(data: TaskCreate) -> Task:
    """Create a new task in the database.

    Args:
        data: TaskCreate with title, description, order

    Returns:
        Task: The newly created Task ORM instance

    Raises:
        ValueError: If title is empty
    """
    if not data.title.strip():
        raise ValueError("Task title cannot be empty")

    async with get_session() as session:
        order = data.order
        if order is None:
            result = await session.execute(select(func.max(Task.order)))
            max_order = result.scalar()
            order = (max_order + 1) if max_order is not None else 0

        task = Task(
            title=data.title.strip(),
            description=data.description.strip(),
            status=TaskStatus.PENDING.value,
            order=order,
        )
        session.add(task)
        await session.flush()
        await session.refresh(task)
        return task


async def get_task(task_id: UUID) -> Task | None:
    """Retrieve a single task by ID.

    Args:
        task_id: UUID of the task

    Returns:
        Task | None: The task if found, None otherwise
    """
    async with get_session() as session:
        result = await session.execute(
            select(Task).where(Task.id == str(task_id))
        )
        return result.scalar_one_or_none()


async def get_all_tasks() -> list[Task]:
    """Retrieve all tasks ordered by their sort order.

    Returns:
        list[Task]: All tasks sorted by order, then created_at
    """
    async with get_session() as session:
        result = await session.execute(
            select(Task).order_by(Task.order.asc(), Task.created_at.asc())
        )
        return list(result.scalars().all())


async def update_task(task_id: UUID, data: TaskUpdate) -> Task | None:
    """Update an existing task with partial data.

    Args:
        task_id: UUID of the task to update
        data: TaskUpdate with fields to change (None fields are skipped)

    Returns:
        Task | None: Updated task if found, None otherwise

    Notes:
        When status changes to 'completed', completed_at is automatically set.
    """
    async with get_session() as session:
        task = await session.get(Task, str(task_id))
        if task is None:
            return None

        update_data = data.model_dump(exclude_unset=True)

        # Keep completed_at consistent with the status.
        new_status = update_data.get("status")
        if new_status == TaskStatus.COMPLETED.value:
            task.completed_at = datetime.now(UTC)
        elif new_status is not None:
            task.completed_at = None

        for field, value in update_data.items():
            setattr(task, field, value)

        task.updated_at = datetime.now(UTC)
        await session.flush()
        await session.refresh(task)
        return task


async def update_task_by_llm(
    task_id: UUID,
    *,
    status: str,
    summary: str,
    llm_response: str,
    confidence: float,
) -> Task | None:
    """Update task fields from LangChain analysis result.

    This is the primary method used by the LLM pipeline to mark tasks complete.

    Args:
        task_id: UUID of the task to update
        status: New status string
        summary: LLM-generated short summary
        llm_response: Full LLM response text
        confidence: Confidence score (0.0-1.0)

    Returns:
        Task | None: Updated task if found, None otherwise
    """
    async with get_session() as session:
        task = await session.get(Task, str(task_id))
        if task is None:
            return None

        task.status = status
        task.summary = summary
        task.llm_response = llm_response
        task.confidence = confidence
        task.updated_at = datetime.now(UTC)

        if status == TaskStatus.COMPLETED.value:
            task.completed_at = datetime.now(UTC)

        await session.flush()
        await session.refresh(task)
        return task


async def delete_task(task_id: UUID) -> bool:
    """Delete a task by ID.

    Args:
        task_id: UUID of the task to delete

    Returns:
        bool: True if deleted, False if not found
    """
    async with get_session() as session:
        task = await session.get(Task, str(task_id))
        if task is None:
            return False
        await session.delete(task)
        return True


async def reorder_tasks(task_ids: list[UUID]) -> list[Task]:
    """Reorder tasks by assigning sequential order values.

    Args:
        task_ids: Ordered list of task UUIDs (first = order 0)

    Returns:
        list[Task]: All tasks in new order
    """
    async with get_session() as session:
        for idx, task_id in enumerate(task_ids):
            task = await session.get(Task, str(task_id))
            if task:
                task.order = idx
                task.updated_at = datetime.now(UTC)

        result = await session.execute(
            select(Task).order_by(Task.order.asc(), Task.created_at.asc())
        )
        return list(result.scalars().all())


async def get_active_tasks() -> list[Task]:
    """Get all tasks that are not yet completed or failed.

    Returns:
        list[Task]: Tasks with status 'pending' or 'in_progress'
    """
    async with get_session() as session:
        result = await session.execute(
            select(Task)
            .where(Task.status.in_([TaskStatus.PENDING.value, TaskStatus.IN_PROGRESS.value]))
            .order_by(Task.order.asc())
        )
        return list(result.scalars().all())


# ---------------------------------------------------------------------------
# Task profiles (snapshots used to reset the workspace)
# ---------------------------------------------------------------------------



def profile_items(profile: TaskProfile) -> list[dict[str, str]]:
    """Decode and sanitise the stored item list."""
    try:
        raw_items = json.loads(profile.tasks_json or "[]")
    except json.JSONDecodeError:
        return []

    items: list[dict[str, str]] = []
    for raw in raw_items:
        if not isinstance(raw, dict):
            continue
        title = str(raw.get("title", "")).strip()
        if not title:
            continue
        items.append({
            "title": title,
            "description": str(raw.get("description", "")),
        })
    return items


def _store_items(profile: TaskProfile, items: list[dict[str, str]]) -> None:
    profile.tasks_json = json.dumps(items, ensure_ascii=False)


async def create_profile(
    name: str,
    items: list[dict[str, str]] | None = None,
) -> TaskProfile:
    """Create a profile.

    ``items=None`` snapshots the current task list (and rejects an empty one);
    an explicit list creates an editable profile, including an empty one.
    """
    cleaned = name.strip()
    if not cleaned:
        raise ValueError("Profile name cannot be empty")

    if items is None:
        tasks = await get_all_tasks()
        if not tasks:
            raise ValueError("Cannot save an empty task list")
        payload = [
            {"title": task.title, "description": task.description}
            for task in tasks
        ]
    else:
        payload = [
            {
                "title": str(item.get("title", "")).strip(),
                "description": str(item.get("description", "")),
            }
            for item in items
            if str(item.get("title", "")).strip()
        ]

    async with get_session() as session:
        profile = TaskProfile(name=cleaned)
        _store_items(profile, payload)
        session.add(profile)
        await session.flush()
        await session.refresh(profile)
        return profile


async def get_profiles() -> list[TaskProfile]:
    """Return saved profiles, newest first."""
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).order_by(TaskProfile.created_at.desc())
        )
        return list(result.scalars().all())


async def get_profile(profile_id: UUID) -> TaskProfile | None:
    """Return a single profile by id."""
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.id == str(profile_id))
        )
        return result.scalar_one_or_none()


async def rename_profile(profile_id: UUID, name: str) -> TaskProfile | None:
    """Rename a profile. Returns None when it does not exist."""
    cleaned = name.strip()
    if not cleaned:
        raise ValueError("Profile name cannot be empty")

    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.id == str(profile_id))
        )
        profile = result.scalar_one_or_none()
        if profile is None:
            return None
        profile.name = cleaned
        await session.flush()
        return profile


async def delete_profile(profile_id: UUID) -> bool:
    """Delete a profile. Returns True if it existed."""
    async with get_session() as session:
        result = await session.execute(
            delete(TaskProfile).where(TaskProfile.id == str(profile_id))
        )
        return bool(result.rowcount)


async def add_profile_item(
    profile_id: UUID,
    title: str,
    description: str,
) -> TaskProfile | None:
    """Append an item to a profile."""
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.id == str(profile_id))
        )
        profile = result.scalar_one_or_none()
        if profile is None:
            return None

        items = profile_items(profile)
        items.append({"title": title.strip(), "description": description})
        _store_items(profile, items)
        await session.flush()
        return profile


async def update_profile_item(
    profile_id: UUID,
    index: int,
    title: str | None,
    description: str | None,
) -> TaskProfile | None:
    """Update one item by position.

    Raises:
        IndexError: If the position does not exist.
    """
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.id == str(profile_id))
        )
        profile = result.scalar_one_or_none()
        if profile is None:
            return None

        items = profile_items(profile)
        if index < 0 or index >= len(items):
            raise IndexError("Profile item not found")

        if title is not None:
            items[index]["title"] = title.strip()
        if description is not None:
            items[index]["description"] = description

        _store_items(profile, items)
        await session.flush()
        return profile


async def delete_profile_item(
    profile_id: UUID,
    index: int,
) -> TaskProfile | None:
    """Remove one item by position.

    Raises:
        IndexError: If the position does not exist.
    """
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.id == str(profile_id))
        )
        profile = result.scalar_one_or_none()
        if profile is None:
            return None

        items = profile_items(profile)
        if index < 0 or index >= len(items):
            raise IndexError("Profile item not found")

        items.pop(index)
        _store_items(profile, items)
        await session.flush()
        return profile


async def reset_from_profile(profile_id: UUID) -> list[Task] | None:
    """Replace the task list with a profile snapshot.

    All items are recreated as ``pending`` in profile order, with cleared
    analysis fields. Returns None if the profile is missing.
    """
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.id == str(profile_id))
        )
        profile = result.scalar_one_or_none()
        if profile is None:
            return None

        items = profile_items(profile)
        await session.execute(delete(Task))

        for index, item in enumerate(items):
            session.add(
                Task(
                    title=item["title"],
                    description=item["description"],
                    status=TaskStatus.PENDING.value,
                    order=index,
                )
            )

        await session.flush()
        result = await session.execute(
            select(Task).order_by(Task.order.asc(), Task.created_at.asc())
        )
        return list(result.scalars().all())
