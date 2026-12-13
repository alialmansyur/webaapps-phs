<?php

namespace Tests\Feature;

use App\Models\Indicator;
use App\Models\Intervention;
use App\Models\Survey;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TargetedInterventionTest extends TestCase
{
    use DatabaseTransactions;

    public function test_surveys_with_unhealthy_indicators_surface_in_intervention_queue_with_indicators(): void
    {
        $roleId = $this->firstOrCreateKaderRole();
        $kader = User::factory()->create([
            'role_id' => $roleId,
            'username' => 'kader_int_'.uniqid(),
            'full_name' => 'Kader Intervensi',
        ]);

        $indicator = Indicator::firstOrCreate(
            ['code' => 'TEST-HYP'],
            ['name' => 'Hipertensi', 'display_group' => 'Penyakit Tidak Menular', 'is_active' => true]
        );

        $survey = $this->createApprovedSurvey($kader->id, '320416', '3204162003');

        // Update summary survey to unhealthy and add indicator summary
        \DB::table('summary_surveys')->updateOrInsert(
            ['survey_id' => $survey->id],
            [
                'household_id' => $survey->respondent->household_id,
                'surveyor_user_id' => $kader->id,
                'survey_year' => 2026,
                'survey_period' => 'semester-1',
                'status' => 'APPROVED',
                'iks_score' => 0.6000,
                'is_iks_healthy' => 0,
                'is_iks_unhealthy' => 1,
                'is_phs_healthy' => 0,
                'created_at' => now(),
                'updated_at' => now(),
            ]
        );

        \DB::table('summary_survey_indicators')->insert([
            'survey_id' => $survey->id,
            'indicator_id' => $indicator->id,
            'indicator_name' => 'Hipertensi',
            'survey_year' => 2026,
            'survey_period' => 'semester-1',
            'status' => 'APPROVED',
            'min_age' => 15,
            'is_applicable' => 1,
            'is_healthy' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Sanctum::actingAs($kader);

        // Fetch backlog "belum"
        $response = $this->getJson('/api/kader/interventions?tab=belum');
        $response->assertOk();
        $response->assertJsonPath('data.0.id', $survey->id);
        $response->assertJsonPath('data.0.status', 'Tidak Sehat');
        $response->assertJsonPath('data.0.unhealthyIndicators.0.name', 'Hipertensi');
        $response->assertJsonPath('data.0.unhealthyIndicators.0.id', $indicator->id);

        // Record targeted intervention
        $createResponse = $this->postJson('/api/kader/interventions', [
            'survey_id' => $survey->id,
            'indicator_id' => $indicator->id,
            'topic' => 'Edukasi Minum Obat Hipertensi Rutin',
            'result' => 'Responden setuju minum obat tiap pagi dan kontrol ke puskesmas',
            'follow_up' => 'Kunjungan cek tensi 2 minggu lagi',
            'next_visit_at' => now()->addDays(14)->toDateTimeString(),
        ]);

        $createResponse->assertCreated();
        $createResponse->assertJsonPath('data.indicator_id', $indicator->id);
        $interventionId = $createResponse->json('data.id');

        // Verify "sudah" tab now includes intervention details
        $sudahResponse = $this->getJson('/api/kader/interventions?tab=sudah');
        $sudahResponse->assertOk();
        $sudahResponse->assertJsonPath('data.0.indicatorId', $indicator->id);
        $sudahResponse->assertJsonPath('data.0.topic', 'Edukasi Minum Obat Hipertensi Rutin');

        // Resolve intervention
        $resolveResponse = $this->postJson("/api/kader/interventions/{$interventionId}/resolve", [
            'outcome_notes' => 'Tekanan darah normal 120/80, minum amlodipin teratur',
        ]);
        $resolveResponse->assertOk();
        $resolveResponse->assertJsonPath('data.status', 'RESOLVED');
        $resolveResponse->assertJsonPath('data.outcome_notes', 'Tekanan darah normal 120/80, minum amlodipin teratur');

        $this->assertDatabaseHas('trx_interventions', [
            'id' => $interventionId,
            'status' => 'RESOLVED',
            'indicator_id' => $indicator->id,
        ]);
    }

    private function firstOrCreateKaderRole(): int
    {
        $existing = \DB::table('roles')->where('code', 'kader')->value('id');
        if ($existing) return (int) $existing;

        return (int) \DB::table('roles')->insertGetId([
            'code' => 'kader',
            'name' => 'Kader',
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function createApprovedSurvey(int $surveyorId, string $districtId, string $villageId): Survey
    {
        \DB::table('reg_provinces')->insertOrIgnore(['id' => '32', 'name' => 'Jawa Barat', 'created_at' => now(), 'updated_at' => now()]);
        \DB::table('reg_regencies')->insertOrIgnore(['id' => '3204', 'province_id' => '32', 'name' => 'Kabupaten Test', 'created_at' => now(), 'updated_at' => now()]);
        \DB::table('reg_districts')->insertOrIgnore(['id' => $districtId, 'regency_id' => '3204', 'name' => 'Kecamatan Test '.$districtId, 'created_at' => now(), 'updated_at' => now()]);
        \DB::table('reg_villages')->insertOrIgnore(['id' => $villageId, 'district_id' => $districtId, 'name' => 'Desa Test '.$villageId, 'created_at' => now(), 'updated_at' => now()]);

        $periodId = \DB::table('mstr_periods')->insertGetId(['year' => random_int(2080, 2150), 'is_active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $questionnaireId = \DB::table('mstr_yearly_questionnaires')->insertGetId(['period_id' => $periodId, 'title' => 'Kuesioner Test', 'created_at' => now(), 'updated_at' => now()]);

        $householdId = \DB::table('mstr_households')->insertGetId([
            'no_kk' => 'KK-'.uniqid(),
            'head_of_family_name' => 'Kepala Keluarga Test',
            'village_id' => $villageId,
            'rw' => '001',
            'rt' => '001',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $respondentId = \DB::table('mstr_respondents')->insertGetId([
            'household_id' => $householdId,
            'nik' => 'NIK-'.uniqid(),
            'name' => 'Responden Hipertensi',
            'gender' => 'L',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return Survey::query()->create([
            'yearly_questionnaire_id' => $questionnaireId,
            'period_id' => $periodId,
            'surveyor_user_id' => $surveyorId,
            'respondent_id' => $respondentId,
            'age_at_survey' => 45,
            'status' => 'APPROVED',
            'submitted_at' => now(),
        ]);
    }
}
