<?php

namespace Tests\Feature;

use App\Models\Indicator;
use App\Models\IndicatorRule;
use App\Models\Period;
use App\Models\Question;
use App\Models\QuestionOption;
use App\Models\ScoringConfig;
use App\Models\ScoringTier;
use App\Models\Section;
use App\Models\Survey;
use App\Models\User;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use App\Services\DynamicScoringEngineService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DynamicScoringEngineTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedRegion();
    }

    public function test_dynamic_scoring_engine_evaluates_unweighted_ratio_and_tiers(): void
    {
        $roleId = $this->firstOrCreateKaderRole();
        $user = User::factory()->create([
            'role_id' => $roleId,
            'username' => 'kader_engine_'.uniqid(),
            'full_name' => 'Kader Engine',
            'district_id' => '320416',
            'village_id' => '3204160001',
        ]);

        $periodId = $this->createPeriodWithScoring('UNWEIGHTED_RATIO');
        $survey = $this->createSurveyWithDynamicRules($user->id, $periodId, ['Y', 'N'], 25);

        $result = DynamicScoringEngineService::evaluateAndPersist($survey->id);

        $this->assertEquals(0.5, (float) $result['iks_score']);
        $this->assertEquals('PRA_SEHAT', $result['tier_code']);
        $this->assertFalse($result['is_iks_healthy']);
        $this->assertTrue($result['is_iks_unhealthy']);

        $this->assertDatabaseHas('summary_surveys', [
            'survey_id' => $survey->id,
            'iks_score' => 0.5000,
            'is_iks_healthy' => 0,
            'is_iks_unhealthy' => 1,
        ]);
    }

    public function test_dynamic_scoring_engine_evaluates_weighted_score(): void
    {
        $roleId = $this->firstOrCreateKaderRole();
        $user = User::factory()->create([
            'role_id' => $roleId,
            'username' => 'kader_engine_w_'.uniqid(),
            'full_name' => 'Kader Engine Weighted',
            'district_id' => '320416',
            'village_id' => '3204160001',
        ]);

        $periodId = $this->createPeriodWithScoring('WEIGHTED_SCORE', [3.0, 1.0]);
        // Rule 1 weight 3 (Answer Y), Rule 2 weight 1 (Answer N) -> Score = 3 / 4 = 0.75
        $survey = $this->createSurveyWithDynamicRules($user->id, $periodId, ['Y', 'N'], 30, [3.0, 1.0]);

        $result = DynamicScoringEngineService::evaluateAndPersist($survey->id);

        $this->assertEquals(0.75, (float) $result['iks_score']);
        $this->assertEquals('PRA_SEHAT', $result['tier_code']);
    }

    public function test_dynamic_scoring_engine_respects_age_applicability(): void
    {
        $roleId = $this->firstOrCreateKaderRole();
        $user = User::factory()->create([
            'role_id' => $roleId,
            'username' => 'kader_engine_age_'.uniqid(),
            'full_name' => 'Kader Engine Age',
            'district_id' => '320416',
            'village_id' => '3204160001',
        ]);

        $periodId = $this->createPeriodWithScoring('UNWEIGHTED_RATIO');
        // Respondent age 8: Rule 1 (min_age 15) becomes NOT applicable, Rule 2 (min_age 5) is applicable
        $survey = $this->createSurveyWithDynamicRules($user->id, $periodId, ['N', 'Y'], 8);

        $result = DynamicScoringEngineService::evaluateAndPersist($survey->id);

        // Only 1 rule is applicable (Rule 2 which answered 'Y') -> iks_score = 1.0
        $this->assertEquals(1.0, (float) $result['iks_score']);
        $this->assertEquals('SEHAT', $result['tier_code']);
        $this->assertTrue($result['is_iks_healthy']);
    }

    public function test_kader_survey_store_auto_approves_and_questions_api_has_branching_metadata(): void
    {
        $roleId = $this->firstOrCreateKaderRole();
        $kader = User::factory()->create([
            'role_id' => $roleId,
            'username' => 'kader_auto_app_'.uniqid(),
            'full_name' => 'Kader Auto Approve',
            'district_id' => '320416',
            'village_id' => '3204160001',
        ]);

        Sanctum::actingAs($kader);

        // Test questions endpoint returns dependencies and sections
        $questionsResponse = $this->getJson('/api/kader/surveys/questions');
        $questionsResponse->assertOk();
        $questionsResponse->assertJsonStructure([
            'questionnaire_id',
            'title',
            'sections',
            'questions' => [
                '*' => [
                    'id',
                    'question_id',
                    'code',
                    'text',
                    'dependencies',
                ]
            ]
        ]);

        $questionsData = $questionsResponse->json('questions');
        $phs203 = collect($questionsData)->firstWhere('code', 'PHS-203');
        $this->assertNotNull($phs203);
        $this->assertNotEmpty($phs203['dependencies']);
        $this->assertEquals('PHS-202', $phs203['dependencies'][0]['depends_on_question_code']);

        // Test store saves survey with status SUBMITTED immediately (no manual verification)
        $responses = collect($questionsData)->map(function ($q) {
            $val = 'Y';
            if (!empty($q['options'])) {
                $val = $q['options'][0]['value'];
            }
            return [
                'question_item_id' => $q['id'],
                'answer' => $val,
            ];
        })->all();

        $storeResponse = $this->postJson('/api/kader/surveys', [
            'questionnaire_id' => $questionsResponse->json('questionnaire_id'),
            'respondent' => [
                'no_kk' => '320416'.random_int(1000000000, 9999999999),
                'nik' => '320416'.random_int(1000000000, 9999999999),
                'nama' => 'Responden Auto Submitted',
                'umur' => 28,
                'gender' => 'L',
                'rt' => '001',
                'rw' => '002',
                'alamat' => 'Desa Sukamaju',
            ],
            'responses' => $responses,
        ]);

        $storeResponse->assertCreated();
        $surveyId = $storeResponse->json('survey_id');

        $this->assertDatabaseHas('trx_surveys', [
            'id' => $surveyId,
            'status' => 'SUBMITTED',
        ]);

        $this->assertDatabaseHas('summary_surveys', [
            'survey_id' => $surveyId,
            'status' => 'SUBMITTED',
        ]);
    }

    private function createPeriodWithScoring(string $method = 'UNWEIGHTED_RATIO', array $weights = [1.0, 1.0]): int
    {
        $this->seedRegion();
        $period = Period::create([
            'year' => random_int(2080, 2150),
            'name' => 'Periode Test ' . uniqid(),
            'is_active' => true,
        ]);

        $config = ScoringConfig::create([
            'period_id' => $period->id,
            'name' => 'Config ' . $period->year,
            'calculation_method' => $method,
            'aggregation_level' => 'INDIVIDUAL',
            'is_published' => true,
        ]);

        ScoringTier::create([
            'scoring_config_id' => $config->id,
            'tier_code' => 'SEHAT',
            'tier_label' => 'Keluarga Sehat',
            'min_score' => 0.8000,
            'max_score' => 1.0000,
            'needs_intervention' => false,
        ]);
        ScoringTier::create([
            'scoring_config_id' => $config->id,
            'tier_code' => 'PRA_SEHAT',
            'tier_label' => 'Keluarga Pra-Sehat',
            'min_score' => 0.5000,
            'max_score' => 0.7999,
            'needs_intervention' => true,
        ]);
        ScoringTier::create([
            'scoring_config_id' => $config->id,
            'tier_code' => 'TIDAK_SEHAT',
            'tier_label' => 'Keluarga Tidak Sehat',
            'min_score' => 0.0000,
            'max_score' => 0.4999,
            'needs_intervention' => true,
        ]);

        return $period->id;
    }

    private function createSurveyWithDynamicRules(int $surveyorId, int $periodId, array $answers, int $age, array $weights = [1.0, 1.0]): Survey
    {
        $questionnaire = YearlyQuestionnaire::create([
            'period_id' => $periodId,
            'title' => 'Kuesioner Dynamic Test',
        ]);

        $config = ScoringConfig::where('period_id', $periodId)->first();

        $ind1 = Indicator::firstOrCreate(['code' => 'IND_TEST_1'], [
            'name' => 'Indikator Test 1',
            'short_name' => 'Test 1',
        ]);
        $ind2 = Indicator::firstOrCreate(['code' => 'IND_TEST_2'], [
            'name' => 'Indikator Test 2',
            'short_name' => 'Test 2',
        ]);

        $q1 = Question::create([
            'code' => 'QD-'.uniqid().'-1',
            'question_text' => 'Soal 1',
            'input_type' => 'RADIO',
            'min_age' => 15,
            'indicator_id' => $ind1->id,
            'is_active' => true,
        ]);
        $q2 = Question::create([
            'code' => 'QD-'.uniqid().'-2',
            'question_text' => 'Soal 2',
            'input_type' => 'RADIO',
            'min_age' => 5,
            'indicator_id' => $ind2->id,
            'is_active' => true,
        ]);

        IndicatorRule::create([
            'scoring_config_id' => $config->id,
            'indicator_id' => $ind1->id,
            'question_id' => $q1->id,
            'target_min_age' => 15,
            'weight' => $weights[0],
            'passing_values' => ['Y'],
        ]);
        IndicatorRule::create([
            'scoring_config_id' => $config->id,
            'indicator_id' => $ind2->id,
            'question_id' => $q2->id,
            'target_min_age' => 5,
            'weight' => $weights[1],
            'passing_values' => ['Y'],
        ]);

        $item1 = YearlyQuestionItem::create([
            'yearly_questionnaire_id' => $questionnaire->id,
            'question_id' => $q1->id,
            'sort_order' => 1,
            'is_mandatory' => true,
        ]);
        $item2 = YearlyQuestionItem::create([
            'yearly_questionnaire_id' => $questionnaire->id,
            'question_id' => $q2->id,
            'sort_order' => 2,
            'is_mandatory' => true,
        ]);

        $villageId = '3204160001';
        $household = \App\Models\Household::create([
            'no_kk' => 'KK-'.uniqid(),
            'head_of_family_name' => 'Kepala Keluarga',
            'village_id' => $villageId,
            'rw' => '001',
            'rt' => '001',
        ]);

        $respondent = \App\Models\Respondent::create([
            'household_id' => $household->id,
            'nik' => 'NIK-'.uniqid(),
            'name' => 'Responden Dynamic',
            'gender' => 'L',
        ]);

        $survey = Survey::create([
            'yearly_questionnaire_id' => $questionnaire->id,
            'period_id' => $periodId,
            'surveyor_user_id' => $surveyorId,
            'respondent_id' => $respondent->id,
            'age_at_survey' => $age,
            'status' => 'APPROVED',
            'submitted_at' => now(),
        ]);

        \DB::table('trx_survey_answers')->insert([
            [
                'survey_id' => $survey->id,
                'yearly_question_item_id' => $item1->id,
                'answer_text' => $answers[0],
                'answer_option_id' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'survey_id' => $survey->id,
                'yearly_question_item_id' => $item2->id,
                'answer_text' => $answers[1],
                'answer_option_id' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        return $survey;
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

    private function seedRegion(): void
    {
        \DB::table('reg_provinces')->insertOrIgnore([
            'id' => '32',
            'name' => 'Jawa Barat',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        \DB::table('reg_regencies')->insertOrIgnore([
            'id' => '3204',
            'province_id' => '32',
            'name' => 'Kabupaten Test',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        \DB::table('reg_districts')->insertOrIgnore([
            'id' => '320416',
            'regency_id' => '3204',
            'name' => 'Kecamatan Test',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        \DB::table('reg_villages')->insertOrIgnore([
            'id' => '3204160001',
            'district_id' => '320416',
            'name' => 'Desa Test',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
