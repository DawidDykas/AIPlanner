"""REST API router for task CRUD operations.

Endpoints:
    GET    /api/tasks          - List all tasks
    POST   /api/tasks          - Create a new task
    GET    /api/tasks/{id}     - Get a single task
    PATCH  /api/tasks/{id}     - Update a task
    DELETE /api/tasks/{id}     - Delete a task
    POST   /api/tasks/reorder  - Reorder tasks
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status

from database import crud
from schemas.task import (
    TaskCreate,
    TaskCreateResponse,
    TaskListResponse,
    TaskReorderRequest,
    TaskResponse,
    TaskUpdate,
)

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get(
    "",
    response_model=TaskListResponse,
    summary="List all tasks",
    description="Retrieve all tasks ordered by their sort position.",
)
async def list_tasks(profile_id: UUID | None = Query(default=None)) -> TaskListResponse:
    """Get tasks, optionally scoped to one profile.

    Returns:
        TaskListResponse with tasks array and total count
    """
    tasks = await crud.get_all_tasks(profile_id)
    return TaskListResponse(
        tasks=[TaskResponse.model_validate(t) for t in tasks],
        total=len(tasks),
    )


@router.post(
    "",
    response_model=TaskCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new task",
    description="Create a new task/topic to track during conversation.",
)
async def create_task(data: TaskCreate) -> TaskCreateResponse:
    """Create a new task.

    Input:
        title: str       - Task title (1-500 chars)
        description: str - Optional description
        order: int       - Sort position (0-indexed)

    Returns:
        TaskCreateResponse with id, title, status, created_at

    Raises:
        422: Validation error (empty title, etc.)
    """
    try:
        task = await crud.create_task(data, data.profile_id)
        return TaskCreateResponse(
            id=UUID(task.id),
            title=task.title,
            status=task.status,
            created_at=task.created_at,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(e),
        ) from e


@router.get(
    "/{task_id}",
    response_model=TaskResponse,
    summary="Get task details",
    description="Retrieve a single task by its UUID.",
)
async def get_task(task_id: UUID) -> TaskResponse:
    """Get a single task.

    Path params:
        task_id: UUID - Task identifier

    Returns:
        TaskResponse with full task details

    Raises:
        404: Task not found
    """
    task = await crud.get_task(task_id)
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task {task_id} not found",
        )
    return TaskResponse.model_validate(task)


@router.patch(
    "/{task_id}",
    response_model=TaskResponse,
    summary="Update a task",
    description="Partially update a task. Only provided fields are changed.",
)
async def update_task(task_id: UUID, data: TaskUpdate) -> TaskResponse:
    """Update an existing task.

    Path params:
        task_id: UUID - Task identifier

    Input (all optional):
        title: str
        description: str
        status: "pending" | "in_progress" | "completed" | "failed"
        order: int

    Returns:
        Updated TaskResponse

    Raises:
        404: Task not found
        422: Validation error
    """
    task = await crud.update_task(task_id, data)
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task {task_id} not found",
        )
    return TaskResponse.model_validate(task)


@router.delete(
    "/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_model=None,
    summary="Delete a task",
    description="Permanently delete a task.",
)
async def delete_task(task_id: UUID) -> None:
    """Delete a task.

    Path params:
        task_id: UUID - Task identifier

    Raises:
        404: Task not found
    """
    deleted = await crud.delete_task(task_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task {task_id} not found",
        )


@router.post(
    "/reorder",
    response_model=TaskListResponse,
    summary="Reorder tasks",
    description="Change the sort order of tasks.",
)
async def reorder_tasks(data: TaskReorderRequest) -> TaskListResponse:
    """Reorder tasks.

    Input:
        items: list[{id: UUID, order: int}] - Ordered task positions

    Returns:
        TaskListResponse with reordered tasks
    """
    ordered_items = sorted(data.items, key=lambda item: item.order)
    task_ids = [item.id for item in ordered_items]
    tasks = await crud.reorder_tasks(task_ids)
    return TaskListResponse(
        tasks=[TaskResponse.model_validate(t) for t in tasks],
        total=len(tasks),
    )
