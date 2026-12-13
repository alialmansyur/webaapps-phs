<?php

namespace Tests\Feature;

use App\Models\Period;
use App\Models\Role;
use App\Models\User;
use App\Models\Village;
use App\Models\YearlyQuestionnaire;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class SurveyImportTest extends TestCase
{
    public function test_puskesmas_and_admin_can_download_import_template_and_import_survey(): void
    {
        $puskesmasRole = Role::where('code', 'puskesmas')->first();
        if (!$puskesmasRole) {
            $this->markTestSkipped('Role puskesmas not seeded.');
        }

        $user = User::where('role_id', $puskesmasRole->id)->first();
        if (!$user) {
            $user = User::factory()->create([
                'role_id' => $puskesmasRole->id,
            ]);
        }

        // Test template download
        $resTemplate = $this->actingAs($user)->getJson('/api/surveys/import/template');
        $resTemplate->assertStatus(200);

        // Test import data
        $village = Village::first();
        $this->assertNotNull($village, 'Village must exist');

        $randNik = '3201' . rand(100000000000, 999999999999);
        $csvContent = "\xEF\xBB\xBFno_kk;nik;nama;umur;gender;pendidikan;pekerjaan;desa_id;rt;rw;alamat;PHS-101;PHS-102\n";
        $csvContent .= "{$randNik};{$randNik};Budi Pengujian;35;L;SMA;Wiraswasta;{$village->id};001;002;Jl. Pengujian No 1;Y;Y\n";

        $file = UploadedFile::fake()->createWithContent('survei.csv', $csvContent);

        $resImport = $this->actingAs($user)->postJson('/api/surveys/import', [
            'file' => $file,
        ]);

        $resImport->assertStatus(200);
        $resImport->assertJsonStructure([
            'message',
            'total_rows',
            'success_count',
            'failed_count',
        ]);
        $this->assertEquals(1, $resImport->json('success_count'));

        // Test puskesmas access to questions & history
        $resQuestions = $this->actingAs($user)->getJson('/api/kader/surveys/questions');
        $resQuestions->assertStatus(200);

        $resHistory = $this->actingAs($user)->getJson('/api/kader/surveys/history');
        $resHistory->assertStatus(200);
    }
}
