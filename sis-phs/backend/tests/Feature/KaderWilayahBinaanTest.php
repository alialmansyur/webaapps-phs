<?php

namespace Tests\Feature;

use App\Models\KaderRegion;
use App\Models\Role;
use App\Models\User;
use App\Models\Village;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class KaderWilayahBinaanTest extends TestCase
{
    use DatabaseTransactions;

    public function test_kader_can_crud_wilayah_binaan(): void
    {
        $roleId = Role::query()->where('code', 'kader')->value('id');
        $village = Village::query()->first();

        $kaderA = User::factory()->create([
            'role_id' => $roleId,
            'username' => 'kader_wil_a_'.uniqid(),
            'full_name' => 'Kader Wilayah A',
            'village_id' => $village->id,
        ]);

        $kaderB = User::factory()->create([
            'role_id' => $roleId,
            'username' => 'kader_wil_b_'.uniqid(),
            'full_name' => 'Kader Wilayah B',
            'village_id' => $village->id,
        ]);

        Sanctum::actingAs($kaderA);

        // 1. Initially empty
        $indexRes = $this->getJson('/api/kader/profile/wilayah');
        $indexRes->assertOk();
        $indexRes->assertJsonPath('meta.total', 0);

        // 2. Create Wilayah Binaan
        $createRes = $this->postJson('/api/kader/profile/wilayah', [
            'village_id' => $village->id,
            'rt' => '01',
            'rw' => '02',
            'notes' => 'Wilayah RT 01 RW 02 dekat posyandu',
        ]);
        $createRes->assertStatus(201);
        $regionId = $createRes->json('data.id');
        $this->assertNotNull($regionId);

        // 3. Duplicate RT/RW should be rejected
        $dupRes = $this->postJson('/api/kader/profile/wilayah', [
            'village_id' => $village->id,
            'rt' => '01',
            'rw' => '02',
        ]);
        $dupRes->assertStatus(422);

        // 4. Update Wilayah Binaan
        $updateRes = $this->putJson("/api/kader/profile/wilayah/{$regionId}", [
            'village_id' => $village->id,
            'rt' => '01',
            'rw' => '03',
            'notes' => 'Pindah ke RW 03',
        ]);
        $updateRes->assertOk();
        $this->assertEquals('03', $updateRes->json('data.rw'));

        // 5. Kader B cannot update or delete Kader A's wilayah
        Sanctum::actingAs($kaderB);
        $otherUpdate = $this->putJson("/api/kader/profile/wilayah/{$regionId}", [
            'village_id' => $village->id,
            'rt' => '01',
            'rw' => '03',
        ]);
        $otherUpdate->assertStatus(404);

        $otherDelete = $this->deleteJson("/api/kader/profile/wilayah/{$regionId}");
        $otherDelete->assertStatus(404);

        // 6. Kader A can delete own wilayah
        Sanctum::actingAs($kaderA);
        $deleteRes = $this->deleteJson("/api/kader/profile/wilayah/{$regionId}");
        $deleteRes->assertOk();
        $this->assertDatabaseMissing('kader_regions', ['id' => $regionId]);
    }
}
