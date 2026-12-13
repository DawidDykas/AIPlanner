"""REST API router for editable task profiles.

Endpoints:
    GET    /api/profiles                    - List snapshots
    POST   /api/profiles                    - Snapshot or create a blank profile
    GET    /api/profiles/{id}               - Profile with editable items
    PATCH  /api/profiles/{id}               - Rename
    DELETE /api/profiles/{id}               - Delete
    POST   /api/profiles/{id}/items         - Add an item
    PATCH  /api/profiles/{id}/items/{index} - Edit an item
    DELETE /api/profiles/{id}/items/{index} - Remove an item
    POST   /api/profiles/{id}/reset         - Apply the profile to tasks
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, HTTPException, status

from database import crud
from database.models import TaskProfile
from schemas.profile import (
    ProfileCreate,
    ProfileDetail,
    ProfileItem,
    ProfileItemUpdate,
    ProfileListResponse,
    ProfileResponse,
    ProfileUpdate,
)
from schemas.task import TaskListResponse, TaskResponse

router = APIRouter(prefix="/api/profiles", tags=["profiles"])


def _to_response(profile: TaskProfile) -> ProfileResponse:
    return ProfileResponse(
        id=profile.id,
        name=profile.name,
        task_count=len(crud.profile_items(profile)),
        created_at=profile.created_at,
    )


def _to_detail(profile: TaskProfile) -> ProfileDetail:
    return ProfileDetail(
        id=profile.id,
        name=profile.name,
        items=[ProfileItem(**item) for item in crud.profile_items(profile)],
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
    description=(
        "Omit `items` to snapshot the current task list. Send `items: []` to "
        "create an empty, editable profile."
    ),
)
async def create_profile(data: ProfileCreate) -> ProfileResponse:
    items = (
        None
        if data.items is None
        else [item.model_dump() for item in data.items]
    )
    try:
        profile = await crud.create_profile(data.name, items)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    return _to_response(profile)


@router.get(
    "/{profile_id}",
    response_model=ProfileDetail,
    summary="Get a profile with items",
)
async def get_profile(profile_id: UUID) -> ProfileDetail:
    profile = await crud.get_profile(profile_id)
    if profile is None:
        raise _not_found()
    return _to_detail(profile)


@router.patch(
    "/{profile_id}",
    response_model=ProfileDetail,
    summary="Rename a profile",
)
async def rename_profile(profile_id: UUID, data: ProfileUpdate) -> ProfileDetail:
    try:
        profile = await crud.rename_profile(profile_id, data.name)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    if profile is None:
        raise _not_found()
    return _to_detail(profile)


@router.delete(
    "/{profile_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_model=None,
    summary="Delete a profile",
)
async def delete_profile(profile_id: UUID) -> None:
    if not await crud.delete_profile(profile_id):
        raise _not_found()


@router.post(
    "/{profile_id}/items",
    response_model=ProfileDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Add an item to a profile",
)
async def add_item(profile_id: UUID, data: ProfileItem) -> ProfileDetail:
    profile = await crud.add_profile_item(profile_id, data.title, data.description)
    if profile is None:
        raise _not_found()
    return _to_detail(profile)


@router.patch(
    "/{profile_id}/items/{index}",
    response_model=ProfileDetail,
    summary="Edit a profile item",
)
async def update_item(
    profile_id: UUID, index: int, data: ProfileItemUpdate
) -> ProfileDetail:
    try:
        profile = await crud.update_profile_item(
            profile_id, index, data.title, data.description
        )
    except IndexError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Item not found"
        ) from exc
    if profile is None:
        raise _not_found()
    return _to_detail(profile)


@router.delete(
    "/{profile_id}/items/{index}",
    response_model=ProfileDetail,
    summary="Remove a profile item",
)
async def delete_item(profile_id: UUID, index: int) -> ProfileDetail:
    try:
        profile = await crud.delete_profile_item(profile_id, index)
    except IndexError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Item not found"
        ) from exc
    if profile is None:
        raise _not_found()
    return _to_detail(profile)


@router.post(
    "/{profile_id}/reset",
    response_model=TaskListResponse,
    summary="Reset from a profile",
    description=(
        "Replace the task list with the profile. Tasks come back as pending, "
        "in profile order and without LLM analysis."
    ),
)
async def reset_profile(profile_id: UUID) -> TaskListResponse:
    tasks = await crud.reset_from_profile(profile_id)
    if tasks is None:
        raise _not_found()
    return TaskListResponse(
        tasks=[TaskResponse.model_validate(task) for task in tasks],
        total=len(tasks),
    )
