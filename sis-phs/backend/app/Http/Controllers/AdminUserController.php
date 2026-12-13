<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\AuthorizesRoleAccess;
use App\Http\Requests\StoreAdminUserRequest;
use App\Http\Requests\UpdateAdminUserRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class AdminUserController extends BaseUserController
{
    use AuthorizesRoleAccess;

    public function index(Request $request): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageAdminUsers($request->user()));
        $records = $this->userManagementService->listAdminUsers($request->user(), $request->all());

        return response()->json([
            ...$this->paginatedUserResponse($records, false),
            'summary' => $this->userManagementService->summarizeAdminUsers($request->user()),
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageAdminUsers($request->user()));
        $user = $this->findInternalUser($id);

        return response()->json(['data' => $this->transformAdminUser($user)]);
    }

    public function store(StoreAdminUserRequest $request): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageAdminUsers($request->user()));
        $user = $this->userManagementService->upsertAdminUser($request->validated());
        $this->activityLogService->log($request->user(), 'admin-user.created', 'user', $user->id, ['username' => $user->username], $request);

        return response()->json(['message' => 'User admin berhasil dibuat.', 'data' => $this->transformAdminUser($user)], 201);
    }

    public function update(UpdateAdminUserRequest $request, int $id): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageAdminUsers($request->user()));
        $user = $this->findInternalUser($id);
        $validated = $request->validated();

        $this->guardAdminAccess(
            $request->user(),
            $user,
            $validated['role_code'] === 'admin' && ($validated['is_active'] ?? $user->is_active),
        );

        $user = $this->userManagementService->upsertAdminUser($validated, $user);
        $this->activityLogService->log($request->user(), 'admin-user.updated', 'user', $user->id, ['username' => $user->username], $request);

        return response()->json(['message' => 'User admin berhasil diperbarui.', 'data' => $this->transformAdminUser($user)]);
    }

    public function resetPassword(Request $request, int $id): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageAdminUsers($request->user()));
        $validated = $request->validate([
            'password' => ['nullable', 'string', 'min:8', 'max:255'],
        ], [
            'password.min' => 'Password baru minimal 8 karakter.',
        ]);
        $user = $this->findInternalUser($id);
        $password = $this->userManagementService->resetPassword($user, $validated['password'] ?? null);
        $this->activityLogService->log($request->user(), 'admin-user.password-reset', 'user', $user->id, ['username' => $user->username], $request);

        return response()->json([
            'message' => 'Password berhasil direset. Sampaikan password sementara ini kepada pengguna.',
            'data' => ['username' => $user->username, 'temporaryPassword' => $password],
        ]);
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $this->abortUnlessRole($this->scopeResolver->canManageAdminUsers($request->user()));
        $validated = $request->validate(['is_active' => ['required', 'boolean']]);
        $user = $this->findInternalUser($id);

        $this->guardAdminAccess($request->user(), $user, $user->role?->code === 'admin' && $validated['is_active']);

        $user = $this->userManagementService->setStatus($user, $validated['is_active']);
        $this->activityLogService->log($request->user(), 'admin-user.status-updated', 'user', $user->id, ['is_active' => $user->is_active], $request);

        return response()->json(['message' => 'Status user berhasil diperbarui.', 'data' => $this->transformAdminUser($user)]);
    }

    /**
     * Internal accounts only; kader accounts are managed through the kader endpoints.
     */
    private function findInternalUser(int $id): User
    {
        return User::query()
            ->with(['role', 'district', 'puskesmas'])
            ->whereHas('role', fn (Builder $builder) => $builder->where('code', '!=', 'kader'))
            ->findOrFail($id);
    }

    /**
     * Prevent locking the system out: an admin cannot demote or deactivate themselves,
     * and the last active admin cannot lose admin access.
     */
    private function guardAdminAccess(User $actor, User $target, bool $remainsActiveAdmin): void
    {
        if ($remainsActiveAdmin) {
            return;
        }

        if ($actor->is($target)) {
            throw ValidationException::withMessages([
                'role_code' => ['Anda tidak dapat menonaktifkan atau mengubah role akun Anda sendiri.'],
            ]);
        }

        $isActiveAdmin = $target->role?->code === 'admin' && $target->is_active;
        $otherActiveAdmins = User::query()
            ->whereKeyNot($target->getKey())
            ->where('is_active', true)
            ->whereHas('role', fn (Builder $builder) => $builder->where('code', 'admin'))
            ->exists();

        if ($isActiveAdmin && ! $otherActiveAdmins) {
            throw ValidationException::withMessages([
                'role_code' => ['Admin aktif terakhir tidak dapat dinonaktifkan atau diubah rolenya.'],
            ]);
        }
    }
}
