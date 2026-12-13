<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\AuthorizesRoleAccess;
use App\Http\Requests\StoreKaderUserRequest;
use App\Http\Requests\UpdateKaderUserRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class KaderUserController extends BaseUserController
{
    use AuthorizesRoleAccess;

    public function index(Request $request): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageKaderUsers($request->user()));
        $records = $this->userManagementService->listKaderUsers($request->user(), $request->all());

        return response()->json([
            ...$this->paginatedUserResponse($records, true),
            'summary' => $this->userManagementService->summarizeKaderUsers($request->user()),
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageKaderUsers($request->user()));
        $user = $this->findManagedKader($request->user(), $id);

        return response()->json(['data' => $this->transformKaderUser($user)]);
    }

    public function store(StoreKaderUserRequest $request): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageKaderUsers($request->user()));
        $user = $this->userManagementService->upsertKaderUser($request->validated());
        $this->activityLogService->log($request->user(), 'kader-user.created', 'user', $user->id, ['username' => $user->username], $request);

        return response()->json(['message' => 'User kader berhasil dibuat.', 'data' => $this->transformKaderUser($user)], 201);
    }

    public function update(UpdateKaderUserRequest $request, int $id): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageKaderUsers($request->user()));
        $user = $this->findManagedKader($request->user(), $id);
        $user = $this->userManagementService->upsertKaderUser($request->validated(), $user);
        $this->activityLogService->log($request->user(), 'kader-user.updated', 'user', $user->id, ['username' => $user->username], $request);

        return response()->json(['message' => 'User kader berhasil diperbarui.', 'data' => $this->transformKaderUser($user)]);
    }

    public function resetPassword(Request $request, int $id): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageKaderUsers($request->user()));
        $validated = $request->validate([
            'password' => ['nullable', 'string', 'min:8', 'max:255'],
        ], [
            'password.min' => 'Password baru minimal 8 karakter.',
        ]);
        $user = $this->findManagedKader($request->user(), $id);
        $password = $this->userManagementService->resetPassword($user, $validated['password'] ?? null);
        $this->activityLogService->log($request->user(), 'kader-user.password-reset', 'user', $user->id, ['username' => $user->username], $request);

        return response()->json([
            'message' => 'Password kader berhasil direset. Sampaikan password sementara ini kepada kader.',
            'data' => ['username' => $user->username, 'temporaryPassword' => $password],
        ]);
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageKaderUsers($request->user()));
        $validated = $request->validate(['is_active' => ['required', 'boolean']]);
        $user = $this->userManagementService->setStatus($this->findManagedKader($request->user(), $id), $validated['is_active']);
        $this->activityLogService->log($request->user(), 'kader-user.status-updated', 'user', $user->id, ['is_active' => $user->is_active], $request);

        return response()->json(['message' => 'Status user berhasil diperbarui.', 'data' => $this->transformKaderUser($user)]);
    }

    /**
     * Resolve a kader account within the actor's visibility scope (puskesmas: own faskes only).
     */
    private function findManagedKader(User $actor, int $id): User
    {
        $query = User::query()
            ->with(['role', 'district', 'puskesmas', 'village'])
            ->whereHas('role', fn (Builder $builder) => $builder->where('code', 'kader'));

        return $this->scopeResolver->applyUserVisibility($query, $actor)->findOrFail($id);
    }
}
