<?php

namespace Tests\Feature;

use App\Models\District;
use App\Models\Faskes;
use App\Models\Household;
use App\Models\Indicator;
use App\Models\Period;
use App\Models\Question;
use App\Models\QuestionOption;
use App\Models\Respondent;
use App\Models\Role;
use App\Models\SummarySurvey;
use App\Models\SummarySurveyIndicator;
use App\Models\Survey;
use App\Models\SurveyAnswer;
use App\Models\User;
use App\Models\Village;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OfficialPhsExportAndValidationTest extends TestCase
{
    use DatabaseTransactions;

    protected User $adminUser;
    protected User $puskesmasUser;
    protected User $dinkesUser;
    protected Survey $survey;
    protected Faskes $faskes;
    protected District $district;
    protected Village $village;
    protected Period $period;

    protected function setUp(): void
    {
        parent::setUp();

        $adminRole = Role::firstOrCreate(['code' => 'admin'], ['name' => 'admin']);
        $puskesmasRole = Role::firstOrCreate(['code' => 'puskesmas'], ['name' => 'puskesmas']);
        $dinkesRole = Role::firstOrCreate(['code' => 'dinkes'], ['name' => 'dinkes']);
        $kaderRole = Role::firstOrCreate(['code' => 'kader'], ['name' => 'kader']);

        $regencyId = DB::table('reg_regencies')->value('id') ?: '3204';
        $this->district = District::firstOrCreate(['id' => '320499'], [
            'name' => 'Kecamatan Uji PHS',
            'regency_id' => $regencyId,
        ]);
        $this->village = Village::firstOrCreate(['id' => '3204992001'], [
            'name' => 'Desa Uji PHS',
            'district_id' => $this->district->id,
        ]);

        $this->faskes = Faskes::firstOrCreate(['code' => 'PKM-UJI-99'], [
            'name' => 'Puskesmas Uji PHS',
            'type' => 'PUSKESMAS',
            'district_id' => $this->district->id,
            'is_active' => true,
        ]);

        $this->period = Period::firstOrCreate(['year' => '2026'], [
            'name' => 'Periode Uji 2026',
            'is_active' => true,
        ]);

        $this->adminUser = User::factory()->create([
            'username' => 'admin_exp_' . uniqid(),
            'full_name' => 'Admin Export Test',
            'role_id' => $adminRole->id,
            'is_active' => true,
        ]);

        $this->puskesmasUser = User::factory()->create([
            'username' => 'pkm_exp_' . uniqid(),
            'full_name' => 'Petugas Puskesmas Test',
            'role_id' => $puskesmasRole->id,
            'puskesmas_id' => $this->faskes->id,
            'is_active' => true,
        ]);

        $this->dinkesUser = User::factory()->create([
            'username' => 'dinkes_exp_' . uniqid(),
            'full_name' => 'Petugas Dinkes Test',
            'role_id' => $dinkesRole->id,
            'is_active' => true,
        ]);

        $kader = User::factory()->create([
            'username' => 'kader_exp_' . uniqid(),
            'full_name' => 'Kader Lapangan Test',
            'role_id' => $kaderRole->id,
            'puskesmas_id' => $this->faskes->id,
            'village_id' => $this->village->id,
            'district_id' => $this->district->id,
            'is_active' => true,
        ]);

        $household = Household::create([
            'no_kk' => '3204990101900001',
            'head_of_family_name' => 'Budi Uji',
            'village_id' => $this->village->id,
            'rw' => '003',
            'rt' => '005',
        ]);

        $respondent = Respondent::create([
            'household_id' => $household->id,
            'nik' => '3204991205950002',
            'name' => 'Budi Uji',
            'gender' => 'L',
            'education' => null,
            'occupation' => null,
        ]);

        $questionnaire = YearlyQuestionnaire::firstOrCreate(
            ['period_id' => $this->period->id],
            ['title' => 'Kuesioner Uji 2026']
        );

        $this->survey = Survey::create([
            'id' => (string) Str::uuid(),
            'yearly_questionnaire_id' => $questionnaire->id,
            'period_id' => $this->period->id,
            'surveyor_user_id' => $kader->id,
            'surveyor_role' => 'KADER',
            'respondent_id' => $respondent->id,
            'age_at_survey' => 30,
            'status' => 'SUBMITTED',
            'submitted_at' => '2026-08-15 10:30:00',
        ]);

        // Create summary_surveys row directly for deterministic testing
        DB::table('summary_surveys')->insert([
            'survey_id' => $this->survey->id,
            'period_id' => $this->period->id,
            'respondent_id' => $respondent->id,
            'household_id' => $household->id,
            'surveyor_user_id' => $kader->id,
            'district_id' => $this->district->id,
            'puskesmas_id' => $this->faskes->id,
            'village_id' => $this->village->id,
            'survey_year' => '2026',
            'survey_period' => 'semester-2',
            'status' => 'SUBMITTED',
            'is_latest' => 1,
            'submitted_at' => '2026-08-15 10:30:00',
            'age_at_survey' => 30,
            'iks_score' => 1.0,
            'is_iks_healthy' => 1,
            'is_iks_unhealthy' => 0,
            'is_phs_healthy' => 1,
            'is_healthy' => 1,
            'total_applicable' => 6,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $indTensi = Indicator::where('code', 'IND_TEKANAN_DARAH')->first();
        if ($indTensi) {
            SummarySurveyIndicator::create([
                'survey_id' => $this->survey->id,
                'period_id' => $this->period->id,
                'indicator_id' => $indTensi->id,
                'indicator_name' => $indTensi->name,
                'district_id' => $this->district->id,
                'puskesmas_id' => $this->faskes->id,
                'village_id' => $this->village->id,
                'survey_year' => '2026',
                'survey_period' => 'semester-2',
                'status' => 'SUBMITTED',
                'submitted_at' => '2026-08-15 10:30:00',
                'min_age' => 15,
                'is_applicable' => true,
                'is_healthy' => true,
            ]);
        }
    }

    public function test_puskesmas_and_dinkes_can_validate_survey_with_proper_rbac(): void
    {
        // Dinkes cannot validate puskesmas level
        Sanctum::actingAs($this->dinkesUser);
        $this->postJson("/api/surveys/records/{$this->survey->id}/validate-puskesmas", [
            'decision' => 'VALID',
        ])->assertStatus(403);

        // Puskesmas can validate puskesmas level
        Sanctum::actingAs($this->puskesmasUser);
        $this->postJson("/api/surveys/records/{$this->survey->id}/validate-puskesmas", [
            'decision' => 'VALID',
            'note' => 'Data lengkap dan sesuai lapangan',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.puskesmas_validation_status', 'VALID');

        // Puskesmas cannot validate dinkes level
        $this->postJson("/api/surveys/records/{$this->survey->id}/validate-dinkes", [
            'decision' => 'VALID',
        ])->assertStatus(403);

        // Dinkes can validate kabupaten/kota level
        Sanctum::actingAs($this->dinkesUser);
        $this->postJson("/api/surveys/records/{$this->survey->id}/validate-dinkes", [
            'decision' => 'INVALID',
            'note' => 'Perlu verifikasi ulang RW',
        ])
            ->assertStatus(200)
            ->assertJsonPath('data.dinkes_validation_status', 'INVALID');
    }

    public function test_official_phs_export_streams_33_columns_and_respects_filters(): void
    {
        // Validate both levels first
        Sanctum::actingAs($this->adminUser);
        $this->postJson("/api/surveys/records/{$this->survey->id}/validate-puskesmas", [
            'decision' => 'VALID',
        ])->assertStatus(200);
        $this->postJson("/api/surveys/records/{$this->survey->id}/validate-dinkes", [
            'decision' => 'VALID',
        ])->assertStatus(200);

        $response = $this->get('/api/admin/reports/phs-official-export?' . http_build_query([
            'startDate' => '2026-08-01',
            'endDate' => '2026-08-31',
            'puskesmasId' => $this->faskes->id,
            'puskesmasValidationStatus' => 'VALID',
            'dinkesValidationStatus' => 'VALID',
        ]));

        $response->assertStatus(200);
        $content = $response->streamedContent();

        $xml = simplexml_load_string($content);
        $this->assertNotFalse($xml, 'Export output must be valid SpreadsheetML XML');

        $rows = $xml->Worksheet->Table->Row;
        $this->assertGreaterThanOrEqual(2, count($rows), 'Should contain header row + at least 1 data row');

        // Verify exact 33 header columns
        $headerCells = $rows[0]->Cell;
        $this->assertCount(33, $headerCells, 'Header must have exactly 33 columns');
        $this->assertSame('Timestamp', (string) $headerCells[0]->Data);
        $this->assertSame('Nomor Kartu Keluarga/ NIK', (string) $headerCells[7]->Data);
        $this->assertSame('Validasi Puskesmas', (string) $headerCells[31]->Data);
        $this->assertSame('Validasi Kabupaten/Kota', (string) $headerCells[32]->Data);

        // Verify data row values
        $dataCells = $rows[1]->Cell;
        $this->assertCount(33, $dataCells, 'Data row must have exactly 33 columns');
        $this->assertSame('2026-08-15 10:30:00', (string) $dataCells[0]->Data);
        $this->assertSame('Kecamatan Uji PHS', (string) $dataCells[1]->Data);
        $this->assertSame('Desa Uji PHS', (string) $dataCells[2]->Data);
        $this->assertSame('Puskesmas Uji PHS', (string) $dataCells[3]->Data);
        $this->assertSame('Kader', (string) $dataCells[4]->Data);
        $this->assertSame('3204990101900001 / 3204991205950002', (string) $dataCells[7]->Data);
        $this->assertSame('20 - 44 Tahun', (string) $dataCells[10]->Data);
        $this->assertSame('-', (string) $dataCells[12]->Data); // Pendidikan Terakhir empty -> '-'
        $this->assertSame('-', (string) $dataCells[13]->Data); // Pekerjaan empty -> '-'
        $this->assertSame('Perilaku Hidup Sehat', (string) $dataCells[30]->Data);
        $this->assertSame('Valid', (string) $dataCells[31]->Data);
        $this->assertSame('Valid', (string) $dataCells[32]->Data);

        // Verify date range filter excludes out-of-range records
        $emptyRes = $this->get('/api/admin/reports/phs-official-export?' . http_build_query([
            'startDate' => '2025-01-01',
            'endDate' => '2025-01-31',
            'puskesmasId' => $this->faskes->id,
        ]));
        $emptyRes->assertStatus(200);
        $emptyXml = simplexml_load_string($emptyRes->streamedContent());
        $this->assertCount(1, $emptyXml->Worksheet->Table->Row, 'Out-of-range filter should only return header row');
    }
}
