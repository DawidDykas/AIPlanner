"""Database CRUD operations for tasks."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import func, select

from database.connection import get_session
from database.models import Task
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
