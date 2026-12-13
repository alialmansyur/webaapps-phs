<?php

namespace Tests\Feature;

use App\Models\District;
use App\Models\Faskes;
use App\Models\Household;
use App\Models\Menu;
use App\Models\Period;
use App\Models\Respondent;
use App\Models\Role;
use App\Models\Survey;
use App\Models\SurveyAnswer;
use App\Models\User;
use App\Models\Village;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use App\Services\DynamicScoringEngineService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminReportsIntegrationTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedRegion();
    }

    public function test_reports_work_cleanly_when_database_is_empty(): void
    {
        $admin = $this->createAdminUser();
        Sanctum::actingAs($admin);

        // 1. Laporan Desa Puskesmas (querying empty year 1999)
        $resDesa = $this->getJson('/api/puskesmas/reports/desa?year=1999');
        $resDesa->assertOk();
        $resDesa->assertJsonStructure(['data', 'meta', 'stats']);
        $this->assertEquals(0, $resDesa->json('stats.totalRespondents'));

        // 2. Capaian Indikator Survey
        $resInd = $this->getJson('/api/admin/reports/survey-indicators?year=1999');
        $resInd->assertOk();
        $resInd->assertJsonStructure(['data', 'meta']);

        // Test search in stats (previously caused SQL 500 error I1)
        $resIndStats = $this->getJson('/api/admin/reports/survey-indicators/stats?search=Tekanan&year=1999');
        $resIndStats->assertOk();
        $resIndStats->assertJsonStructure(['indicators', 'respondents', 'avgHealthy', 'lowestIndicator', 'targetValue']);

        // 3. Rekap PHS Kabupaten
        $resPhs = $this->getJson('/api/admin/reports/phs-kabupaten?year=1999');
        $resPhs->assertOk();
        $resPhs->assertJsonStructure(['data', 'meta', 'indicators', 'ageBrackets', 'districtTotalRow']);
        $this->assertNotEmpty($resPhs->json('indicators'));
        $this->assertNotEmpty($resPhs->json('ageBrackets'));

        $resPhsStats = $this->getJson('/api/admin/reports/phs-kabupaten/stats?year=1999');
        $resPhsStats->assertOk();
        $this->assertArrayHasKey('artTotal', $resPhsStats->json());

        // 4. Laporan IKS Wilayah
        $resIks = $this->getJson('/api/admin/reports/iks?year=1999');
        $resIks->assertOk();
        $resIks->assertJsonStructure(['data', 'meta']);

        $resIksStats = $this->getJson('/api/admin/reports/iks/stats?year=1999');
        $resIksStats->assertOk();
        $this->assertEquals('0.00', $resIksStats->json('avgIks'));
    }

    public function test_reports_calculate_iks_consistently_from_actual_surveys(): void
    {
        $admin = $this->createAdminUser();
        $kaderRole = Role::firstOrCreate(['code' => 'kader'], ['name' => 'Kader', 'is_active' => true]);

        $faskes = Faskes::firstOrCreate(
            ['code' => 'PKM-TEST-01'],
            ['name' => 'Puskesmas Cimaung Test', 'district_id' => '320416', 'is_active' => true]
        );

        $village = Village::where('district_id', '320416')->first();
        DB::table('mstr_faskes_villages')->updateOrInsert(
            ['faskes_id' => $faskes->id, 'village_id' => $village->id],
            ['created_at' => now(), 'updated_at' => now()]
        );

        $kader = User::factory()->create([
            'role_id' => $kaderRole->id,
            'username' => 'kader_report_'.uniqid(),
            'full_name' => 'Kader Laporan Test',
            'district_id' => '320416',
            'village_id' => $village->id,
            'puskesmas_id' => $faskes->id,
        ]);

        $period = Period::where('is_active', true)->first();
        if (!$period) {
            $period = Period::create([
                'year' => '2026',
                'name' => 'Periode Tahunan 2026',
                'type' => 'REGULAR',
                'start_date' => '2026-01-01',
                'end_date' => '2026-12-31',
                'status' => 'ACTIVE',
                'is_active' => true,
            ]);
        }

        // Set target to 19
        DB::table('mstr_yearly_targets')->updateOrInsert(
            ['period_id' => $period->id],
            ['target_value' => 19, 'updated_at' => now()]
        );

        $questionnaire = YearlyQuestionnaire::firstOrCreate(
            ['period_id' => $period->id],
            ['title' => 'Kuesioner 2026', 'is_active' => true]
        );

        // Create household & respondent
        $household = Household::create([
            'no_kk' => '320416' . rand(1000000000, 9999999999),
            'head_of_family_name' => 'Kepala Keluarga Test',
            'village_id' => $village->id,
        ]);

        $respondent = Respondent::create([
            'household_id' => $household->id,
            'nik' => '320416' . rand(1000000000, 9999999999),
            'name' => 'Responden Dewasa Sehat',
            'gender' => 'L',
        ]);

        // Create survey for respondent age 25
        $survey = Survey::create([
            'id' => Str::uuid()->toString(),
            'yearly_questionnaire_id' => $questionnaire->id,
            'period_id' => $period->id,
            'surveyor_user_id' => $kader->id,
            'respondent_id' => $respondent->id,
            'age_at_survey' => 25,
            'status' => 'APPROVED',
            'submitted_at' => now(),
        ]);

        // Link all 6 indicator questions with answer 'Y'
        $items = YearlyQuestionItem::where('yearly_questionnaire_id', $questionnaire->id)->get();
        foreach ($items as $item) {
            SurveyAnswer::create([
                'survey_id' => $survey->id,
                'yearly_question_item_id' => $item->id,
                'answer_text' => 'Y',
            ]);
        }

        // Run engine
        DynamicScoringEngineService::evaluateAndPersist($survey->id);

        // Verify summary table has new columns populated
        $this->assertDatabaseHas('summary_surveys', [
            'survey_id' => $survey->id,
            'period_id' => $period->id,
            'respondent_id' => $respondent->id,
            'is_latest' => 1,
            'is_healthy' => 1,
            'total_applicable' => 6,
        ]);

        Sanctum::actingAs($admin);

        // Verify Desa Report reflects the 100% healthy respondent and 'ACHIEVED' status
        $resDesa = $this->getJson('/api/puskesmas/reports/desa?puskesmasId=' . $faskes->id);
        $resDesa->assertOk();
        $this->assertEquals(1, $resDesa->json('stats.totalRespondents'));
        $this->assertEquals(100.0, (float) $resDesa->json('stats.overallIks'));
        $villageRow = collect($resDesa->json('data'))->firstWhere('villageId', $village->id);
        $this->assertNotNull($villageRow);
        $this->assertEquals('ACHIEVED', $villageRow['status']);
        $this->assertEquals('Tercapai', $villageRow['statusLabel']);

        // Verify PHS Kabupaten has same artTotal and healthyIndividuals
        $resPhs = $this->getJson('/api/admin/reports/phs-kabupaten?puskesmasId=' . $faskes->id);
        $resPhs->assertOk();
        $this->assertEquals(1, $resPhs->json('stats.artTotal'));
        $this->assertEquals(1, $resPhs->json('stats.healthyIndividuals'));

        // Verify IKS Wilayah has same status and counts
        $resIks = $this->getJson('/api/admin/reports/iks?puskesmasId=' . $faskes->id);
        $resIks->assertOk();
        $this->assertEquals(100, $resIks->json('stats.avgHealthy'));
        $iksVillage = collect($resIks->json('data'))->firstWhere('villageId', $village->id);
        $this->assertEquals(1, $iksVillage['surveyedFamilies']);
        $this->assertEquals('excellent', $iksVillage['rankingStatus']);

        // Verify Survey Indicators has 1 respondent across applicable indicators
        $resInd = $this->getJson('/api/admin/reports/survey-indicators?puskesmasId=' . $faskes->id);
        $resInd->assertOk();
        $this->assertEquals(6, $resInd->json('stats.totalRespondents')); // 6 indicators x 1 respondent
        $this->assertEquals(100, $resInd->json('stats.avgHealthy'));
    }

    public function test_puskesmas_user_is_scoped_to_own_faskes(): void
    {
        $puskesmasRole = Role::firstOrCreate(['code' => 'puskesmas'], ['name' => 'Puskesmas', 'is_active' => true]);

        $faskes1 = Faskes::firstOrCreate(['code' => 'PKM-SCOPE-01'], ['name' => 'Puskesmas Scope 1', 'district_id' => '320416', 'is_active' => true]);
        $faskes2 = Faskes::firstOrCreate(['code' => 'PKM-SCOPE-02'], ['name' => 'Puskesmas Scope 2', 'district_id' => '320416', 'is_active' => true]);

        $userPkm = User::factory()->create([
            'role_id' => $puskesmasRole->id,
            'username' => 'user_pkm_'.uniqid(),
            'full_name' => 'Puskesmas User 1',
            'puskesmas_id' => $faskes1->id,
        ]);

        Sanctum::actingAs($userPkm);

        $res = $this->getJson('/api/puskesmas/reports/desa');
        $res->assertOk();
        // Every row in data must be from faskes1
        foreach ($res->json('data') as $row) {
            $this->assertEquals($faskes1->id, $row['puskesmasId']);
        }
    }

    public function test_menu_access_middleware_enforces_permissions(): void
    {
        // Role with no menus
        $customRole = Role::create([
            'code' => 'test-no-access',
            'name' => 'No Access Role',
            'is_active' => true,
        ]);

        $user = User::factory()->create([
            'role_id' => $customRole->id,
            'username' => 'user_no_menu_'.uniqid(),
            'full_name' => 'No Menu User',
        ]);

        Sanctum::actingAs($user);

        // Calling report route without menu permission should be forbidden (403)
        $res = $this->getJson('/api/puskesmas/reports/desa');
        $res->assertStatus(403);

        // Now grant menu permission to this role
        $menu = Menu::firstOrCreate(
            ['code' => 'puskesmas-reports-desa'],
            ['title' => 'Laporan Capaian Desa', 'path' => '/puskesmas/reports/desa', 'is_active' => true]
        );
        $customRole->menus()->attach($menu->id);

        // Now it should pass
        $resAllowed = $this->getJson('/api/puskesmas/reports/desa');
        $resAllowed->assertOk();
    }

    public function test_phs_reports_deliver_dynamic_indicators_and_age_brackets_for_export(): void
    {
        $admin = $this->createAdminUser();
        Sanctum::actingAs($admin);

        // 1. Rekap PHS Kabupaten
        $resPhs = $this->getJson('/api/admin/reports/phs-kabupaten');
        $resPhs->assertOk();
        $resPhs->assertJsonStructure([
            'data',
            'meta',
            'indicators',
            'ageBrackets',
            'districtTotalRow',
        ]);

        $indicators = $resPhs->json('indicators');
        $this->assertNotEmpty($indicators);
        foreach ($indicators as $ind) {
            $this->assertArrayHasKey('code', $ind);
            $this->assertArrayHasKey('min_age', $ind);
            $this->assertArrayHasKey('header_label', $ind);
            $this->assertStringContainsString('Jumlah Individu/Anggota Rumah Tangga (ART)', $ind['header_label']);
        }

        $ageBrackets = $resPhs->json('ageBrackets');
        $this->assertNotEmpty($ageBrackets);
        $bracketAges = collect($ageBrackets)->pluck('age')->all();
        $this->assertContains(10, $bracketAges);
        $this->assertContains(15, $bracketAges);

        // 2. Laporan Desa Puskesmas
        $resDesa = $this->getJson('/api/puskesmas/reports/desa');
        $resDesa->assertOk();
        $resDesa->assertJsonStructure(['data', 'meta', 'stats', 'indicators', 'ageBrackets']);
    }

    protected function createAdminUser(): User
    {
        $adminRole = Role::firstOrCreate(['code' => 'admin'], ['name' => 'Admin', 'is_active' => true]);
        return User::factory()->create([
            'role_id' => $adminRole->id,
            'username' => 'admin_test_'.uniqid(),
            'full_name' => 'Admin Test',
        ]);
    }

    protected function seedRegion(): void
    {
        District::firstOrCreate(['id' => '320416'], ['name' => 'CIMAUNG']);
        Village::firstOrCreate(['id' => '3204160001', 'district_id' => '320416'], ['name' => 'CIMAUNG']);
        Village::firstOrCreate(['id' => '3204160002', 'district_id' => '320416'], ['name' => 'CAMPURMEKAR']);
    }
}
