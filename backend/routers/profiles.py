"""REST API router for task profiles.

Endpoints:
    GET    /api/profiles             - List saved snapshots
    POST   /api/profiles             - Snapshot the current task list
    DELETE /api/profiles/{id}        - Delete a snapshot
    POST   /api/profiles/{id}/reset  - Replace tasks with the snapshot
"""

from __future__ import annotations

import json
from uuid import UUID

from fastapi import APIRouter, HTTPException, status

from database import crud
from database.models import TaskProfile
from schemas.profile import ProfileCreate, ProfileListResponse, ProfileResponse
from schemas.task import TaskListResponse, TaskResponse

router = APIRouter(prefix="/api/profiles", tags=["profiles"])


def _to_response(profile: TaskProfile) -> ProfileResponse:
    try:
        task_count = len(json.loads(profile.tasks_json or "[]"))
    except json.JSONDecodeError:
        task_count = 0
    return ProfileResponse(
        id=profile.id,
        name=profile.name,
        task_count=task_count,
        created_at=profile.created_at,
    )


@router.get(
    "",
    response_model=ProfileListResponse,
    summary="List profiles",
    description="Saved task-list snapshots, newest first.",
)
async def list_profiles() -> ProfileListResponse:
    profiles = await crud.get_profiles()
    return ProfileListResponse(profiles=[_to_response(profile) for profile in profiles])


@router.post(
    "",
    response_model=ProfileResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a profile",
    description="Snapshot the current task list (titles, descriptions, order).",
)
async def create_profile(data: ProfileCreate) -> ProfileResponse:
    try:
        profile = await crud.create_profile(data.name)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    return _to_response(profile)


@router.delete(
    "/{profile_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_model=None,
    summary="Delete a profile",
)
async def delete_profile(profile_id: UUID) -> None:
    if not await crud.delete_profile(profile_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found"
        )


@router.post(
    "/{profile_id}/reset",
    response_model=TaskListResponse,
    summary="Reset from a profile",
    description=(
        "Replace the task list with the snapshot. Tasks come back as pending, "
        "with their saved order and no LLM analysis."
    ),
)
async def reset_profile(profile_id: UUID) -> TaskListResponse:
    tasks = await crud.reset_from_profile(profile_id)
    if tasks is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found"
        )
    return TaskListResponse(
        tasks=[TaskResponse.model_validate(task) for task in tasks],
        total=len(tasks),
    )
