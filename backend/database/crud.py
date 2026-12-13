"""Database CRUD operations for tasks and profiles."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, func, select

from database.connection import get_session
from database.models import ProfileTask, Task, TaskProfile
from schemas.task import TaskCreate, TaskStatus, TaskUpdate

# ---------------------------------------------------------------------------
# Tasks
# ---------------------------------------------------------------------------


async def create_task(data: TaskCreate, profile_id: UUID | None = None) -> Task:
    """Create a task inside a profile (default profile when omitted).

    Raises:
        ValueError: If the title is empty or the profile does not exist.
    """
    if not data.title.strip():
        raise ValueError("Task title cannot be empty")

    target_profile_id = str(profile_id) if profile_id is not None else None
    if target_profile_id is None:
        default = await get_default_profile()
        if default is None:
            default = await ensure_default_profile()
        target_profile_id = default.id
    elif await get_profile(UUID(target_profile_id)) is None:
        raise ValueError("Profile not found")

    async with get_session() as session:
        order = data.order
        if order is None:
            result = await session.execute(
                select(func.max(Task.order))
                .join(ProfileTask, ProfileTask.task_id == Task.id)
                .where(ProfileTask.profile_id == target_profile_id)
            )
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
        session.add(ProfileTask(profile_id=target_profile_id, task_id=task.id))
        await session.flush()
        await session.refresh(task)
        return task


async def get_task(task_id: UUID) -> Task | None:
    """Retrieve a single task by ID."""
    async with get_session() as session:
        result = await session.execute(
            select(Task).where(Task.id == str(task_id))
        )
        return result.scalar_one_or_none()


async def get_all_tasks(profile_id: UUID | None = None) -> list[Task]:
    """Retrieve tasks ordered by sort order, optionally scoped to a profile."""
    async with get_session() as session:
        statement = select(Task)
        if profile_id is not None:
            statement = statement.join(
                ProfileTask, ProfileTask.task_id == Task.id
            ).where(ProfileTask.profile_id == str(profile_id))
        result = await session.execute(
            statement.order_by(Task.order.asc(), Task.created_at.asc())
        )
        return list(result.scalars().all())


async def update_task(task_id: UUID, data: TaskUpdate) -> Task | None:
    """Update an existing task with partial data.

    When status changes to completed, completed_at is set; otherwise it is
    cleared.
    """
    async with get_session() as session:
        task = await session.get(Task, str(task_id))
        if task is None:
            return None

        update_data = data.model_dump(exclude_unset=True)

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
    """Update task fields from a LangChain analysis result."""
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
    """Delete a task and its profile membership."""
    async with get_session() as session:
        task = await session.get(Task, str(task_id))
        if task is None:
            return False
        await session.execute(
            delete(ProfileTask).where(ProfileTask.task_id == str(task_id))
        )
        await session.delete(task)
        return True


async def reorder_tasks(task_ids: list[UUID]) -> list[Task]:
    """Reorder tasks by assigning sequential order values."""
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


async def get_active_tasks(profile_id: UUID | None = None) -> list[Task]:
    """Tasks with status pending/in_progress, optionally scoped to a profile."""
    async with get_session() as session:
        statement = select(Task).where(
            Task.status.in_([TaskStatus.PENDING.value, TaskStatus.IN_PROGRESS.value])
        )
        if profile_id is not None:
            statement = statement.join(
                ProfileTask, ProfileTask.task_id == Task.id
            ).where(ProfileTask.profile_id == str(profile_id))
        result = await session.execute(statement.order_by(Task.order.asc()))
        return list(result.scalars().all())


# ---------------------------------------------------------------------------
# Profiles
# ---------------------------------------------------------------------------


async def get_default_profile() -> TaskProfile | None:
    """Return the auto-created Default profile."""
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.is_default.is_(True))
        )
        return result.scalar_one_or_none()


async def ensure_default_profile() -> TaskProfile:
    """Create Default if needed and attach orphan tasks to it."""
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.is_default.is_(True))
        )
        profile = result.scalar_one_or_none()
        if profile is None:
            profile = TaskProfile(name="Default", is_default=True)
            session.add(profile)
            await session.flush()
            await session.refresh(profile)

        assigned = select(ProfileTask.task_id)
        orphan_result = await session.execute(
            select(Task.id).where(Task.id.not_in(assigned))
        )
        for task_id in orphan_result.scalars().all():
            session.add(ProfileTask(profile_id=profile.id, task_id=task_id))

        await session.flush()
        return profile


async def get_profiles() -> list[TaskProfile]:
    """Return profiles, Default first, then newest."""
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).order_by(
                TaskProfile.is_default.desc(), TaskProfile.created_at.asc()
            )
        )
        return list(result.scalars().all())


async def get_profile(profile_id: UUID) -> TaskProfile | None:
    """Return a single profile by id."""
    async with get_session() as session:
        result = await session.execute(
            select(TaskProfile).where(TaskProfile.id == str(profile_id))
        )
        return result.scalar_one_or_none()


async def count_profile_tasks(profile_id: UUID) -> int:
    """Number of tasks belonging to a profile."""
    async with get_session() as session:
        result = await session.execute(
            select(func.count())
            .select_from(ProfileTask)
            .where(ProfileTask.profile_id == str(profile_id))
        )
        return int(result.scalar() or 0)


async def create_profile(name: str) -> TaskProfile:
    """Create an empty profile.

    Raises:
        ValueError: If the name is blank.
    """
    cleaned = name.strip()
    if not cleaned:
        raise ValueError("Profile name cannot be empty")

    async with get_session() as session:
        profile = TaskProfile(name=cleaned, is_default=False)
        session.add(profile)
        await session.flush()
        await session.refresh(profile)
        return profile


async def delete_profile(profile_id: UUID) -> bool:
    """Delete a non-default profile together with its tasks.

    Raises:
        ValueError: If the profile is the Default one.
    """
    async with get_session() as session:
        profile = await session.get(TaskProfile, str(profile_id))
        if profile is None:
            return False
        if profile.is_default:
            raise ValueError("The default profile cannot be deleted")

        task_ids = await session.execute(
            select(ProfileTask.task_id).where(
                ProfileTask.profile_id == str(profile_id)
            )
        )
        ids = list(task_ids.scalars().all())
        if ids:
            await session.execute(delete(Task).where(Task.id.in_(ids)))
        await session.execute(
            delete(ProfileTask).where(ProfileTask.profile_id == str(profile_id))
        )
        await session.delete(profile)
        return True


async def delete_profile_task(profile_id: UUID, task_id: UUID) -> bool:
    """Delete a task only when it belongs to the given profile."""
    async with get_session() as session:
        membership = await session.execute(
            select(ProfileTask).where(
                ProfileTask.profile_id == str(profile_id),
                ProfileTask.task_id == str(task_id),
            )
        )
        if membership.scalar_one_or_none() is None:
            return False

        task = await session.get(Task, str(task_id))
        if task is not None:
            await session.delete(task)
        await session.execute(
            delete(ProfileTask).where(
                ProfileTask.profile_id == str(profile_id),
                ProfileTask.task_id == str(task_id),
            )
        )
        return True


async def reset_profile(profile_id: UUID) -> list[Task] | None:
    """Reset every task in a profile to its initial state.

    Clears status, summary, LLM response, confidence and completed_at.
    Returns None when the profile does not exist.
    """
    async with get_session() as session:
        profile = await session.get(TaskProfile, str(profile_id))
        if profile is None:
            return None

        result = await session.execute(
            select(Task)
            .join(ProfileTask, ProfileTask.task_id == Task.id)
            .where(ProfileTask.profile_id == str(profile_id))
            .order_by(Task.order.asc())
        )
        tasks = list(result.scalars().all())
        now = datetime.now(UTC)
        for task in tasks:
            task.status = TaskStatus.PENDING.value
            task.summary = ""
            task.llm_response = ""
            task.confidence = None
            task.completed_at = None
            task.updated_at = now

        await session.flush()
        return tasks
