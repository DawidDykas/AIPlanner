"""REST API router for task profiles.

A profile is a named workspace; every task belongs to one profile. The
Default profile is created automatically and cannot be deleted.

Endpoints:
    GET    /api/profiles                    - List profiles with task counts
    POST   /api/profiles                    - Create an empty profile
    DELETE /api/profiles/{id}               - Delete a profile and its tasks
    GET    /api/profiles/{id}/tasks         - Tasks in a profile
    POST   /api/profiles/{id}/tasks         - Add a task to a profile
    DELETE /api/profiles/{id}/tasks/{task}  - Remove a task from a profile
    POST   /api/profiles/{id}/reset         - Reset progress for its tasks
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, HTTPException, status

from database import crud
from database.models import TaskProfile
from schemas.profile import ProfileCreate, ProfileListResponse, ProfileResponse
from schemas.task import (
    TaskCreate,
    TaskCreateResponse,
    TaskListResponse,
    TaskResponse,
)

router = APIRouter(prefix="/api/profiles", tags=["profiles"])


async def _to_response(profile: TaskProfile) -> ProfileResponse:
    return ProfileResponse(
        id=profile.id,
        name=profile.name,
        is_default=profile.is_default,
        task_count=await crud.count_profile_tasks(UUID(profile.id)),
        created_at=profile.created_at,
    )


def _not_found() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found"
    )


@router.get(
    "",
    response_model=ProfileListResponse,
    summary="List profiles",
    description="Profiles with their task counts, Default first.",
)
async def list_profiles() -> ProfileListResponse:
    profiles = await crud.get_profiles()
    return ProfileListResponse(
        profiles=[await _to_response(profile) for profile in profiles]
    )


@router.post(
    "",
    response_model=ProfileResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an empty profile",
)
async def create_profile(data: ProfileCreate) -> ProfileResponse:
    try:
        profile = await crud.create_profile(data.name)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    return await _to_response(profile)


@router.delete(
    "/{profile_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_model=None,
    summary="Delete a profile and its tasks",
)
async def delete_profile(profile_id: UUID) -> None:
    try:
        deleted = await crud.delete_profile(profile_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    if not deleted:
        raise _not_found()


@router.get(
    "/{profile_id}/tasks",
    response_model=TaskListResponse,
    summary="List tasks in a profile",
)
async def list_profile_tasks(profile_id: UUID) -> TaskListResponse:
    if await crud.get_profile(profile_id) is None:
        raise _not_found()
    tasks = await crud.get_all_tasks(profile_id)
    return TaskListResponse(
        tasks=[TaskResponse.model_validate(task) for task in tasks],
        total=len(tasks),
    )


@router.post(
    "/{profile_id}/tasks",
    response_model=TaskCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a task to a profile",
)
async def create_profile_task(
    profile_id: UUID, data: TaskCreate
) -> TaskCreateResponse:
    if await crud.get_profile(profile_id) is None:
        raise _not_found()
    try:
        task = await crud.create_task(data, profile_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    return TaskCreateResponse(
        id=UUID(task.id),
        title=task.title,
        status=task.status,
        created_at=task.created_at,
    )


@router.delete(
    "/{profile_id}/tasks/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_model=None,
    summary="Remove a task from a profile",
)
async def delete_profile_task(profile_id: UUID, task_id: UUID) -> None:
    if not await crud.delete_profile_task(profile_id, task_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Task not found in profile"
        )


@router.post(
    "/{profile_id}/reset",
    response_model=TaskListResponse,
    summary="Reset progress in a profile",
    description=(
        "Every task returns to pending with cleared summary, LLM response, "
        "confidence and completed_at. Titles and order are untouched."
    ),
)
async def reset_profile(profile_id: UUID) -> TaskListResponse:
    tasks = await crud.reset_profile(profile_id)
    if tasks is None:
        raise _not_found()
    return TaskListResponse(
        tasks=[TaskResponse.model_validate(task) for task in tasks],
        total=len(tasks),
    )
