<?php

namespace App\Services;

use App\Models\DinkesPuskesmas;
use App\Models\Faskes;
use App\Models\FaskesVillage;
use App\Models\Role;
use App\Models\Survey;
use App\Models\User;
use App\Models\UserScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class UserManagementService
{
    private const UNSUBMITTED_SURVEY_STATUSES = ['DRAFT', 'NEEDS_SYNC', 'READY_SUBMIT', 'VOID'];

    public function __construct(
        private readonly ScopeResolverService $scopeResolver,
    ) {
    }

    public function listAdminUsers(User $actor, array $filters): LengthAwarePaginator
    {
        $query = User::query()
            ->with(['role', 'district', 'puskesmas'])
            ->whereHas('role', fn (Builder $builder) => $builder->whereIn('code', ['admin', 'dinkes', 'puskesmas', 'auditor', 'analis']));

        $this->scopeResolver->applyUserVisibility($query, $actor);
        $this->applyCommonFilters($query, $filters);

        if (! empty($filters['role'])) {
            $query->whereHas('role', fn (Builder $builder) => $builder->where('code', $filters['role']));
        }

        return $query->orderBy('full_name')->paginate($filters['per_page'] ?? 10);
    }

    public function listKaderUsers(User $actor, array $filters): LengthAwarePaginator
    {
        $query = User::query()
            ->with(['role', 'district', 'puskesmas', 'village'])
            ->withCount(['surveys as submitted_surveys_count' => fn (Builder $builder) => $builder->whereNotIn('status', self::UNSUBMITTED_SURVEY_STATUSES)])
            ->whereHas('role', fn (Builder $builder) => $builder->where('code', 'kader'));

        $this->scopeResolver->applyUserVisibility($query, $actor);
        $this->applyCommonFilters($query, $filters);

        if (! empty($filters['village_id'])) {
            $query->where('village_id', $filters['village_id']);
        }

        return $query->orderBy('full_name')->paginate($filters['per_page'] ?? 10);
    }

    public function upsertAdminUser(array $data, ?User $user = null): User
    {
        return DB::transaction(function () use ($data, $user): User {
            $role = Role::query()->where('code', $data['role_code'])->firstOrFail();
            $record = $user ?? new User();

            // Only puskesmas accounts are bound to a faskes; their district follows the faskes.
            $puskesmasId = $role->code === 'puskesmas' ? ($data['puskesmas_id'] ?? null) : null;
            $districtId = $puskesmasId
                ? (Faskes::query()->whereKey($puskesmasId)->value('district_id') ?? ($data['district_id'] ?? null))
                : ($data['district_id'] ?? null);

            $record->fill([
                'name' => $data['full_name'],
                'username' => $data['username'],
                'full_name' => $data['full_name'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
                'role_id' => $role->id,
                'district_id' => $districtId,
                'puskesmas_id' => $puskesmasId,
                'village_id' => null,
                'kader_code' => null,
                'coverage_area' => null,
                'is_active' => $data['is_active'] ?? ($user ? $record->is_active : true),
                'must_reset_password' => $data['must_reset_password'] ?? ($user ? $record->must_reset_password : true),
            ]);

            if (! empty($data['password'])) {
                $record->password = $data['password'];
            }

            $record->save();

            $this->syncScopes($record);

            // Deactivation or a role change invalidates existing sessions.
            if ($user && (! $record->is_active || $record->wasChanged('role_id'))) {
                $record->tokens()->delete();
            }

            if ($role->code === 'dinkes' && ! empty($data['managed_puskesmas_ids'])) {
                DinkesPuskesmas::query()->where('dinkes_user_id', $record->id)->delete();
                foreach ($data['managed_puskesmas_ids'] as $puskesmasId) {
                    DinkesPuskesmas::query()->create([
                        'dinkes_user_id' => $record->id,
                        'puskesmas_id' => $puskesmasId,
                    ]);
                }
            }

            return $record->fresh(['role', 'district', 'puskesmas']);
        });
    }

    public function upsertKaderUser(array $data, ?User $user = null): User
    {
        $role = Role::query()->where('code', 'kader')->firstOrFail();

        // Several kaders may serve the same village. The village must still belong to the
        // coverage of the chosen puskesmas so surveys stay attributable to kader, desa and faskes.
        // Only re-check when the assignment changes, so legacy kaders can still be edited.
        $assignmentChanged = ! $user
            || (int) $user->puskesmas_id !== (int) $data['puskesmas_id']
            || (string) $user->village_id !== (string) $data['village_id'];

        if ($assignmentChanged) {
            $mappedVillage = FaskesVillage::query()
                ->where('faskes_id', $data['puskesmas_id'])
                ->where('village_id', $data['village_id'])
                ->exists();

            if (! $mappedVillage) {
                throw ValidationException::withMessages([
                    'village_id' => ['Desa tidak termasuk cakupan puskesmas yang dipilih.'],
                ]);
            }
        }

        return DB::transaction(function () use ($data, $user, $role): User {
            $faskes = Faskes::find($data['puskesmas_id']);
            $record = $user ?? new User();

            $record->fill([
                'name' => $data['full_name'],
                'username' => $data['username'],
                'full_name' => $data['full_name'],
                // Contact data is completed by the kader on the profile page; keep it when not sent.
                'email' => array_key_exists('email', $data) ? $data['email'] : $record->email,
                'phone' => array_key_exists('phone', $data) ? $data['phone'] : $record->phone,
                'role_id' => $role->id,
                'district_id' => $faskes ? $faskes->district_id : null,
                'puskesmas_id' => $data['puskesmas_id'],
                'village_id' => $data['village_id'],
                'kader_code' => $data['kader_code'],
                'coverage_area' => array_key_exists('coverage_area', $data) ? $data['coverage_area'] : $record->coverage_area,
                'is_active' => $data['is_active'] ?? ($user ? $record->is_active : true),
                'must_reset_password' => $data['must_reset_password'] ?? ($user ? $record->must_reset_password : true),
            ]);

            if (! empty($data['password'])) {
                $record->password = $data['password'];
            }

            $record->save();
            $this->syncScopes($record);

            if ($user && ! $record->is_active) {
                $record->tokens()->delete();
            }

            return $record->fresh(['role', 'district', 'puskesmas', 'village']);
        });
    }

    public function setStatus(User $user, bool $isActive): User
    {
        DB::transaction(function () use ($user, $isActive): void {
            $user->forceFill(['is_active' => $isActive])->save();

            if (! $isActive) {
                $user->tokens()->delete();
            }
        });

        return $user->fresh(['role', 'district', 'puskesmas', 'village']);
    }

    /**
     * Reset a password on behalf of the user and return the plain password so it can be shown once.
     * All existing sessions of the user are revoked and a password change is required.
     */
    public function resetPassword(User $user, ?string $password = null): string
    {
        $plain = $password ?: Str::password(10, symbols: false);

        DB::transaction(function () use ($user, $plain): void {
            $user->forceFill([
                'password' => $plain,
                'must_reset_password' => true,
            ])->save();

            $user->tokens()->delete();
        });

        return $plain;
    }

    public function summarizeKaderUsers(User $actor): array
    {
        $query = User::query()->whereHas('role', fn (Builder $builder) => $builder->where('code', 'kader'));
        $this->scopeResolver->applyUserVisibility($query, $actor);

        $total = (clone $query)->count();
        $active = (clone $query)->where('is_active', true)->count();
        $totalSurveys = Survey::query()
            ->whereIn('surveyor_user_id', (clone $query)->select('users.id'))
            ->whereNotIn('status', self::UNSUBMITTED_SURVEY_STATUSES)
            ->count();

        return [
            'total' => $total,
            'active' => $active,
            'inactive' => $total - $active,
            'totalSurveys' => $totalSurveys,
        ];
    }

    public function summarizeAdminUsers(User $actor): array
    {
        $query = User::query()->whereHas('role', fn (Builder $builder) => $builder->where('code', '!=', 'kader'));
        $this->scopeResolver->applyUserVisibility($query, $actor);

        return [
            'total' => (clone $query)->count(),
            'active' => (clone $query)->where('is_active', true)->count(),
            'puskesmasAdmins' => (clone $query)->whereHas('role', fn (Builder $builder) => $builder->where('code', 'puskesmas'))->count(),
            'districtLevel' => (clone $query)->whereNull('puskesmas_id')->whereNotNull('district_id')->count(),
        ];
    }

    private function applyCommonFilters(Builder $query, array $filters): void
    {
        if (! empty($filters['search'])) {
            $keyword = mb_strtolower($filters['search']);
            $query->where(function (Builder $builder) use ($keyword): void {
                $builder
                    ->whereRaw('LOWER(username) LIKE ?', ["%{$keyword}%"])
                    ->orWhereRaw('LOWER(full_name) LIKE ?', ["%{$keyword}%"])
                    ->orWhereRaw('LOWER(email) LIKE ?', ["%{$keyword}%"])
                    ->orWhereRaw('LOWER(phone) LIKE ?', ["%{$keyword}%"]);
            });
        }

        if (($filters['status'] ?? null) === 'active') {
            $query->where('is_active', true);
        } elseif (($filters['status'] ?? null) === 'inactive') {
            $query->where('is_active', false);
        }

        if (! empty($filters['district_id'])) {
            $query->where('district_id', $filters['district_id']);
        }

        if (! empty($filters['puskesmas_id'])) {
            $query->where('puskesmas_id', $filters['puskesmas_id']);
        }
    }

    private function syncScopes(User $user): void
    {
        UserScope::query()->where('user_id', $user->id)->delete();

        UserScope::query()->create([
            'user_id' => $user->id,
            'scope_type' => $user->role?->code ?? 'custom',
            'district_id' => $user->district_id,
            'puskesmas_id' => $user->puskesmas_id,
            'village_id' => $user->village_id,
            'is_primary' => true,
        ]);
    }
}
