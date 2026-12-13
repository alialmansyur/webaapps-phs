<?php

namespace Tests\Feature;

use App\Models\Menu;
use App\Models\Period;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class UserAccessAndSessionTest extends TestCase
{
    use DatabaseTransactions;

    private const PASSWORD = 'Rahasia123';

    // ---------------------------------------------------------------
    // Session & authentication
    // ---------------------------------------------------------------

    public function test_forgot_password_never_discloses_a_reset_token(): void
    {
        $admin = $this->makeUser('admin');

        $known = $this->postJson('/api/auth/forgot-password', ['username' => $admin->username]);
        $unknown = $this->postJson('/api/auth/forgot-password', ['username' => 'tidak-ada-'.uniqid()]);

        $known->assertOk()->assertJsonMissingPath('data');
        $unknown->assertOk();
        $this->assertSame($known->json('message'), $unknown->json('message'));
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $admin->email]);
    }

    public function test_token_expires_sixty_minutes_after_login_even_when_active(): void
    {
        $kader = $this->makeUser('kader');
        $login = $this->login($kader);
        $token = $login->json('token');

        $this->assertNotNull($login->json('expires_at'));

        $this->travel(59)->minutes();
        $this->requestMe($token)->assertOk()->assertJsonPath('token_expires_at', fn ($value) => $value !== null);

        // Activity right before the deadline does not extend the session.
        $this->travel(2)->minutes();
        $this->requestMe($token)->assertUnauthorized();
        $this->requestWithToken($token, 'GET', '/api/kader/profile')->assertUnauthorized();
    }

    public function test_logout_revokes_the_token(): void
    {
        $kader = $this->makeUser('kader');
        $token = $this->login($kader)->json('token');

        $this->requestWithToken($token, 'POST', '/api/auth/logout')->assertOk();
        $this->requestMe($token)->assertUnauthorized();
    }

    public function test_deactivated_user_and_inactive_role_lose_access_immediately(): void
    {
        $kader = $this->makeUser('kader');
        $token = $this->login($kader)->json('token');

        $kader->forceFill(['is_active' => false])->save();
        $this->requestMe($token)->assertUnauthorized();

        $puskesmas = $this->makeUser('puskesmas');
        $puskesmasToken = $this->login($puskesmas)->json('token');
        Role::query()->where('code', 'puskesmas')->update(['is_active' => false]);

        $this->requestMe($puskesmasToken)->assertUnauthorized();
        $this->postJson('/api/auth/login', ['username' => $puskesmas->username, 'password' => self::PASSWORD])
            ->assertStatus(422);
    }

    public function test_deactivating_a_kader_revokes_existing_tokens(): void
    {
        $admin = $this->makeUser('admin');
        $kader = $this->makeKader($this->faskesWithVillage());
        $this->login($kader);
        $this->assertSame(1, $kader->tokens()->count());

        Sanctum::actingAs($admin);
        $this->patchJson("/api/admin/users/kader/{$kader->id}/status", ['is_active' => false])->assertOk();

        $this->assertSame(0, $kader->tokens()->count());
    }

    public function test_login_is_rate_limited(): void
    {
        $kader = $this->makeUser('kader');

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/auth/login', ['username' => $kader->username, 'password' => 'salah'])->assertStatus(422);
        }

        $this->postJson('/api/auth/login', ['username' => $kader->username, 'password' => 'salah'])->assertStatus(429);
    }

    // ---------------------------------------------------------------
    // Puskesmas scoping on kader management
    // ---------------------------------------------------------------

    public function test_puskesmas_only_manages_kaders_of_its_own_faskes(): void
    {
        [$ownFaskes, $otherFaskes] = $this->twoFaskesWithVillages();
        $operator = $this->makeUser('puskesmas', ['puskesmas_id' => $ownFaskes['faskes_id']]);
        $ownKader = $this->makeKader($ownFaskes);
        $foreignKader = $this->makeKader($otherFaskes);

        Sanctum::actingAs($operator);

        $ids = collect($this->getJson('/api/admin/users/kader?per_page=100&search='.$ownKader->username)->assertOk()->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($ownKader->id));

        $foreignIds = collect($this->getJson('/api/admin/users/kader?per_page=100&search='.$foreignKader->username)->assertOk()->json('data'))->pluck('id');
        $this->assertFalse($foreignIds->contains($foreignKader->id));

        $this->getJson("/api/admin/users/kader/{$foreignKader->id}")->assertNotFound();
        $this->putJson("/api/admin/users/kader/{$foreignKader->id}", $this->kaderPayload($foreignKader, $otherFaskes))->assertNotFound();
        $this->patchJson("/api/admin/users/kader/{$foreignKader->id}/status", ['is_active' => false])->assertNotFound();
        $this->postJson("/api/admin/users/kader/{$foreignKader->id}/reset-password")->assertNotFound();
        $this->assertTrue($foreignKader->fresh()->is_active);

        $this->getJson("/api/admin/users/kader/{$ownKader->id}")->assertOk();
    }

    public function test_puskesmas_cannot_create_kader_for_another_faskes_or_touch_non_kader_accounts(): void
    {
        [$ownFaskes, $otherFaskes] = $this->twoFaskesWithVillages();
        $operator = $this->makeUser('puskesmas', ['puskesmas_id' => $ownFaskes['faskes_id']]);
        $admin = $this->makeUser('admin');

        Sanctum::actingAs($operator);

        // A village of another faskes is rejected because the faskes is forced to the operator's own.
        $this->postJson('/api/admin/users/kader', [
            'username' => 'kader_x_'.uniqid(),
            'full_name' => 'Kader Lintas',
            'password' => self::PASSWORD,
            'puskesmas_id' => $otherFaskes['faskes_id'],
            'village_id' => $otherFaskes['village_id'],
            'kader_code' => 'KD-'.uniqid(),
        ])->assertStatus(422)->assertJsonValidationErrors('village_id');

        $created = $this->postJson('/api/admin/users/kader', [
            'username' => 'kader_y_'.uniqid(),
            'full_name' => 'Kader Sendiri',
            'password' => self::PASSWORD,
            'puskesmas_id' => $otherFaskes['faskes_id'],
            'village_id' => $ownFaskes['village_id'],
            'kader_code' => 'KD-'.uniqid(),
        ])->assertCreated();
        $this->assertSame((int) $ownFaskes['faskes_id'], (int) $created->json('data.puskesmasId'));

        $this->putJson("/api/admin/users/kader/{$admin->id}", $this->kaderPayload($admin, $ownFaskes))->assertNotFound();
        $this->assertSame('admin', $admin->fresh()->role->code);
    }

    // ---------------------------------------------------------------
    // Kader CRUD & reset by admin
    // ---------------------------------------------------------------

    public function test_kader_can_be_edited_in_a_village_with_several_active_kaders_and_email_is_kept(): void
    {
        $faskes = $this->faskesWithVillage();
        $admin = $this->makeUser('admin');
        $this->makeKader($faskes);
        $kader = $this->makeKader($faskes, ['email' => 'kader_'.uniqid().'@example.test']);

        Sanctum::actingAs($admin);
        $payload = $this->kaderPayload($kader, $faskes, ['full_name' => 'Nama Baru']);
        unset($payload['email']);

        $this->putJson("/api/admin/users/kader/{$kader->id}", $payload)->assertOk();

        $fresh = $kader->fresh();
        $this->assertSame('Nama Baru', $fresh->full_name);
        $this->assertSame($kader->email, $fresh->email);
    }

    public function test_kader_code_must_be_unique(): void
    {
        $faskes = $this->faskesWithVillage();
        $admin = $this->makeUser('admin');
        $existing = $this->makeKader($faskes);

        Sanctum::actingAs($admin);
        $this->postJson('/api/admin/users/kader', [
            'username' => 'kader_dup_'.uniqid(),
            'full_name' => 'Kader Duplikat',
            'password' => self::PASSWORD,
            'puskesmas_id' => $faskes['faskes_id'],
            'village_id' => $faskes['village_id'],
            'kader_code' => $existing->kader_code,
        ])->assertStatus(422)->assertJsonValidationErrors('kader_code');
    }

    public function test_admin_reset_password_sets_temporary_password_and_revokes_sessions(): void
    {
        $admin = $this->makeUser('admin');
        $kader = $this->makeKader($this->faskesWithVillage());
        $oldToken = $this->login($kader)->json('token');

        Sanctum::actingAs($admin);
        $response = $this->postJson("/api/admin/users/kader/{$kader->id}/reset-password")->assertOk();
        $temporary = $response->json('data.temporaryPassword');

        $this->assertNotEmpty($temporary);
        $this->assertTrue($kader->fresh()->must_reset_password);
        $this->assertSame(0, $kader->tokens()->count());

        $this->app['auth']->forgetGuards();
        $this->requestMe($oldToken)->assertUnauthorized();
        $this->postJson('/api/auth/login', ['username' => $kader->username, 'password' => $temporary])->assertOk();

        $this->app['auth']->forgetGuards();
        Sanctum::actingAs($admin);
        $this->postJson("/api/admin/users/kader/{$kader->id}/reset-password", ['password' => 'PasswordAdmin1'])
            ->assertOk()
            ->assertJsonPath('data.temporaryPassword', 'PasswordAdmin1');
    }

    // ---------------------------------------------------------------
    // Internal users & lockout guards
    // ---------------------------------------------------------------

    public function test_admin_endpoint_does_not_operate_on_kader_accounts(): void
    {
        $admin = $this->makeUser('admin');
        $kader = $this->makeKader($this->faskesWithVillage());

        Sanctum::actingAs($admin);
        $this->getJson("/api/admin/users/admin/{$kader->id}")->assertNotFound();
        $this->putJson("/api/admin/users/admin/{$kader->id}", [
            'username' => $kader->username,
            'full_name' => $kader->full_name,
            'role_code' => 'admin',
        ])->assertNotFound();
        $this->assertSame('kader', $kader->fresh()->role->code);
    }

    public function test_admin_cannot_lock_themselves_out(): void
    {
        $admin = $this->makeUser('admin');
        Sanctum::actingAs($admin);

        $this->patchJson("/api/admin/users/admin/{$admin->id}/status", ['is_active' => false])->assertStatus(422);
        $this->putJson("/api/admin/users/admin/{$admin->id}", [
            'username' => $admin->username,
            'full_name' => $admin->full_name,
            'role_code' => 'analis',
            'is_active' => true,
        ])->assertStatus(422);

        $this->assertTrue($admin->fresh()->is_active);
        $this->assertSame('admin', $admin->fresh()->role->code);
    }

    public function test_last_active_admin_cannot_be_deactivated(): void
    {
        $target = $this->makeUser('admin');
        User::query()
            ->whereKeyNot($target->id)
            ->whereHas('role', fn ($query) => $query->where('code', 'admin'))
            ->update(['is_active' => false]);

        // actingAs bypasses the token status check, so an inactive admin can act as the caller here.
        Sanctum::actingAs($this->makeUser('admin', ['is_active' => false]));
        $this->patchJson("/api/admin/users/admin/{$target->id}/status", ['is_active' => false])->assertStatus(422);
        $this->assertTrue($target->fresh()->is_active);

        $this->makeUser('admin');
        $this->patchJson("/api/admin/users/admin/{$target->id}/status", ['is_active' => false])->assertOk();
    }

    public function test_puskesmas_operator_requires_a_faskes(): void
    {
        $admin = $this->makeUser('admin');
        Sanctum::actingAs($admin);

        $this->postJson('/api/admin/users/admin', [
            'username' => 'pkm_'.uniqid(),
            'full_name' => 'Operator Tanpa Faskes',
            'password' => self::PASSWORD,
            'role_code' => 'puskesmas',
        ])->assertStatus(422)->assertJsonValidationErrors('puskesmas_id');
    }

    // ---------------------------------------------------------------
    // Profile, periods, RBAC
    // ---------------------------------------------------------------

    public function test_profile_update_cannot_change_role_and_contact_data_is_optional(): void
    {
        $kader = $this->makeKader($this->faskesWithVillage());
        Sanctum::actingAs($kader);

        $this->putJson('/api/kader/profile', [
            'full_name' => 'Kader Mandiri',
            'phone' => null,
            'email' => null,
            'role_id' => Role::query()->where('code', 'admin')->value('id'),
            'is_active' => false,
            'puskesmas_id' => 999999,
        ])->assertOk();

        $fresh = $kader->fresh();
        $this->assertSame('Kader Mandiri', $fresh->full_name);
        $this->assertSame('kader', $fresh->role->code);
        $this->assertTrue($fresh->is_active);
        $this->assertSame((int) $kader->puskesmas_id, (int) $fresh->puskesmas_id);
    }

    public function test_password_change_clears_reset_flag_and_signs_out_other_devices(): void
    {
        $kader = $this->makeKader($this->faskesWithVillage(), ['must_reset_password' => true]);
        $deviceA = $this->login($kader)->json('token');
        $this->app['auth']->forgetGuards();
        $deviceB = $this->login($kader)->json('token');

        $this->requestWithToken($deviceA, 'PUT', '/api/kader/profile/password', [
            'current_password' => self::PASSWORD,
            'password' => 'PasswordBaru9',
            'password_confirmation' => 'PasswordBaru9',
        ])->assertOk();

        $this->assertFalse($kader->fresh()->must_reset_password);
        $this->requestMe($deviceB)->assertUnauthorized();
        $this->requestMe($deviceA)->assertOk();
    }

    public function test_every_role_can_open_its_own_profile(): void
    {
        $operator = $this->makeUser('puskesmas', ['puskesmas_id' => $this->faskesWithVillage()['faskes_id']]);
        Sanctum::actingAs($operator);

        $this->getJson('/api/kader/profile')->assertOk()->assertJsonPath('id', $operator->id);
        $this->getJson('/api/kader/profile/wilayah')->assertForbidden();
    }

    public function test_only_one_period_can_be_active(): void
    {
        $admin = $this->makeUser('admin');
        $year = 2090 + random_int(0, 9);
        Period::query()->where('year', $year)->delete();
        $current = Period::query()->create(['year' => $year, 'name' => 'Periode Uji', 'type' => 'REGULAR', 'status' => 'ACTIVE', 'is_active' => true]);
        $next = Period::query()->create(['year' => $year - 50, 'name' => 'Periode Uji 2', 'type' => 'REGULAR', 'status' => 'DRAFT', 'is_active' => false]);

        Sanctum::actingAs($admin);
        $this->patchJson("/api/admin/settings/periods/{$next->id}/status", ['status' => 'ACTIVE'])->assertOk();

        $this->assertSame([$next->id], Period::query()->where('is_active', true)->pluck('id')->all());
        $this->assertSame('CLOSED', $current->fresh()->status);
    }

    public function test_puskesmas_can_read_periods_but_not_change_them(): void
    {
        $operator = $this->makeUser('puskesmas', ['puskesmas_id' => $this->faskesWithVillage()['faskes_id']]);
        Sanctum::actingAs($operator);

        $this->getJson('/api/admin/settings/periods')->assertOk();
        $this->postJson('/api/admin/settings/periods', [])->assertForbidden();
    }

    public function test_admin_role_always_keeps_the_rbac_menu(): void
    {
        $admin = $this->makeUser('admin');
        Sanctum::actingAs($admin);

        $this->putJson('/api/admin/rbac/matrix', ['role_menus' => ['admin' => ['admin-users-admin']]])->assertOk();

        $codes = Role::query()->where('code', 'admin')->first()->menus()->pluck('code')->all();
        $this->assertContains('admin-settings-rbac', $codes);
        $this->assertContains('admin-users-admin', $codes);
        $this->assertTrue(Menu::query()->where('code', 'admin-settings-rbac')->exists());
    }

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------

    private function makeUser(string $roleCode, array $attributes = []): User
    {
        Role::query()->where('code', $roleCode)->update(['is_active' => true]);

        return User::factory()->create(array_merge([
            'role_id' => Role::query()->where('code', $roleCode)->value('id'),
            'username' => $roleCode.'_test_'.uniqid(),
            'full_name' => ucfirst($roleCode).' Test',
            'password' => Hash::make(self::PASSWORD),
            'is_active' => true,
            'must_reset_password' => false,
        ], $attributes));
    }

    private function makeKader(array $faskes, array $attributes = []): User
    {
        return $this->makeUser('kader', array_merge([
            'email' => null,
            'puskesmas_id' => $faskes['faskes_id'],
            'village_id' => $faskes['village_id'],
            'kader_code' => 'KD-'.uniqid(),
        ], $attributes));
    }

    private function kaderPayload(User $user, array $faskes, array $overrides = []): array
    {
        return array_merge([
            'username' => $user->username,
            'full_name' => $user->full_name,
            'email' => $user->email,
            'puskesmas_id' => $faskes['faskes_id'],
            'village_id' => $faskes['village_id'],
            'kader_code' => $user->kader_code ?: 'KD-'.uniqid(),
            'is_active' => true,
        ], $overrides);
    }

    private function faskesWithVillage(): array
    {
        return $this->twoFaskesWithVillages()[0];
    }

    private function twoFaskesWithVillages(): array
    {
        $rows = DB::table('mstr_faskes_villages')
            ->select('faskes_id', DB::raw('MIN(village_id) as village_id'))
            ->groupBy('faskes_id')
            ->orderBy('faskes_id')
            ->limit(2)
            ->get()
            ->map(fn ($row) => ['faskes_id' => (int) $row->faskes_id, 'village_id' => (string) $row->village_id])
            ->all();

        if (count($rows) < 2) {
            $this->markTestSkipped('Butuh minimal dua faskes dengan desa binaan.');
        }

        return $rows;
    }

    private function login(User $user): TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->postJson('/api/auth/login', ['username' => $user->username, 'password' => self::PASSWORD])->assertOk();
    }

    private function requestMe(string $token): TestResponse
    {
        return $this->requestWithToken($token, 'GET', '/api/auth/me');
    }

    private function requestWithToken(string $token, string $method, string $uri, array $data = []): TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token)->json($method, $uri, $data);
    }
}
