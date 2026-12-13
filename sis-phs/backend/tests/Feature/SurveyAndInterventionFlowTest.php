<?php

namespace Tests\Feature;

use App\Models\District;
use App\Models\Faskes;
use App\Models\Household;
use App\Models\Indicator;
use App\Models\IndicatorRule;
use App\Models\InterventionCase;
use App\Models\Period;
use App\Models\Question;
use App\Models\QuestionOption;
use App\Models\Respondent;
use App\Models\Role;
use App\Models\ScoringConfig;
use App\Models\Survey;
use App\Models\SurveyAnswer;
use App\Models\User;
use App\Models\Village;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SurveyAndInterventionFlowTest extends TestCase
{
    use DatabaseTransactions;

    protected User $kader;
    protected User $kaderOther;
    protected User $puskesmasUser;
    protected User $adminUser;
    protected Period $period;
    protected YearlyQuestionnaire $questionnaire;
    protected Indicator $indicatorHypertension;
    protected Indicator $indicatorSmoke;
    protected YearlyQuestionItem $itemHypertension;
    protected YearlyQuestionItem $itemSmoke;
    protected Faskes $faskesA;
    protected Faskes $faskesB;
    protected Village $villageA;
    protected District $district;

    protected function setUp(): void
    {
        parent::setUp();

        $adminRole = Role::firstOrCreate(['code' => 'admin'], ['name' => 'admin']);
        $puskesmasRole = Role::firstOrCreate(['code' => 'puskesmas'], ['name' => 'puskesmas']);
        $kaderRole = Role::firstOrCreate(['code' => 'kader'], ['name' => 'kader']);

        $this->district = District::firstOrCreate(['id' => '320416'], ['name' => 'Kecamatan Test']);
        $this->villageA = Village::firstOrCreate(['id' => '3204162001'], ['name' => 'Desa A', 'district_id' => '320416']);

        $this->faskesA = Faskes::firstOrCreate(['code' => 'PKM-A'], [
            'name' => 'Puskesmas A',
            'type' => 'PUSKESMAS',
            'district_id' => '320416',
        ]);

        $this->faskesB = Faskes::firstOrCreate(['code' => 'PKM-B'], [
            'name' => 'Puskesmas B',
            'type' => 'PUSKESMAS',
            'district_id' => '320416',
        ]);

        $this->period = Period::firstOrCreate(['year' => '2026'], [
            'name' => 'Periode 2026',
            'is_active' => true,
        ]);
        $this->period->update(['is_active' => true]);

        $this->kader = User::factory()->create([
            'username' => 'kader_' . uniqid(),
            'full_name' => 'Kader Test',
            'role_id' => $kaderRole->id,
            'puskesmas_id' => $this->faskesA->id,
            'village_id' => $this->villageA->id,
            'district_id' => '320416',
            'is_active' => true,
        ]);

        $this->kaderOther = User::factory()->create([
            'username' => 'kader_other_' . uniqid(),
            'full_name' => 'Kader Other Test',
            'role_id' => $kaderRole->id,
            'puskesmas_id' => $this->faskesA->id,
            'village_id' => $this->villageA->id,
            'district_id' => '320416',
            'is_active' => true,
        ]);

        $this->puskesmasUser = User::factory()->create([
            'username' => 'pkm_' . uniqid(),
            'full_name' => 'Puskesmas User Test',
            'role_id' => $puskesmasRole->id,
            'puskesmas_id' => $this->faskesA->id,
            'is_active' => true,
        ]);

        $this->adminUser = User::factory()->create([
            'username' => 'admin_' . uniqid(),
            'full_name' => 'Admin User Test',
            'role_id' => $adminRole->id,
            'is_active' => true,
        ]);

        $this->setupIndicatorsAndQuestions();
    }

    protected function setupIndicatorsAndQuestions(): void
    {
        $this->indicatorHypertension = Indicator::firstOrCreate(['code' => 'IND-HT'], [
            'name' => 'Penderita Hipertensi Berobat Teratur',
            'short_name' => 'Hipertensi',
            'is_active' => true,
        ]);

        $this->indicatorSmoke = Indicator::firstOrCreate(['code' => 'IND-ROKOK'], [
            'name' => 'Tidak Merokok',
            'short_name' => 'Merokok',
            'is_active' => true,
        ]);

        $this->questionnaire = YearlyQuestionnaire::firstOrCreate(
            ['period_id' => $this->period->id],
            ['title' => 'Kuesioner 2026', 'is_active' => true]
        );

        $qHt = Question::firstOrCreate(['code' => 'PHS-HT'], [
            'question_text' => 'Apakah penderita hipertensi berobat teratur?',
            'indicator_id' => $this->indicatorHypertension->id,
            'input_type' => 'RADIO',
            'min_age' => 15,
            'is_active' => true,
        ]);

        QuestionOption::firstOrCreate(['question_id' => $qHt->id, 'value' => 'Y'], ['label' => 'Ya']);
        QuestionOption::firstOrCreate(['question_id' => $qHt->id, 'value' => 'N'], ['label' => 'Tidak']);

        $qSmoke = Question::firstOrCreate(['code' => 'PHS-SMK'], [
            'question_text' => 'Apakah Anda merokok?',
            'indicator_id' => $this->indicatorSmoke->id,
            'input_type' => 'RADIO',
            'min_age' => 10,
            'is_active' => true,
        ]);

        // Smoke question: "Tidak" merokok = Y (healthy), "Ya" merokok = N (unhealthy)
        QuestionOption::firstOrCreate(['question_id' => $qSmoke->id, 'value' => 'Y'], ['label' => 'Tidak']);
        QuestionOption::firstOrCreate(['question_id' => $qSmoke->id, 'value' => 'N'], ['label' => 'Ya']);

        $this->itemHypertension = YearlyQuestionItem::firstOrCreate([
            'yearly_questionnaire_id' => $this->questionnaire->id,
            'question_id' => $qHt->id,
        ], ['sort_order' => 1, 'is_mandatory' => true]);

        $this->itemSmoke = YearlyQuestionItem::firstOrCreate([
            'yearly_questionnaire_id' => $this->questionnaire->id,
            'question_id' => $qSmoke->id,
        ], ['sort_order' => 2, 'is_mandatory' => true]);

        $scoringConfig = ScoringConfig::firstOrCreate(
            ['period_id' => $this->period->id],
            [
                'calculation_method' => 'ALL_OR_NOTHING',
                'is_published' => true,
            ]
        );

        IndicatorRule::firstOrCreate([
            'scoring_config_id' => $scoringConfig->id,
            'indicator_id' => $this->indicatorHypertension->id,
            'question_id' => $qHt->id,
        ], [
            'passing_rule_type' => 'VALUE_IN',
            'passing_values' => ['Y'],
            'when_not_asked' => 'SKIP',
            'target_min_age' => 15,
        ]);

        IndicatorRule::firstOrCreate([
            'scoring_config_id' => $scoringConfig->id,
            'indicator_id' => $this->indicatorSmoke->id,
            'question_id' => $qSmoke->id,
        ], [
            'passing_rule_type' => 'VALUE_IN',
            'passing_values' => ['Y'],
            'when_not_asked' => 'SKIP',
            'target_min_age' => 10,
        ]);
    }

    protected function buildCompleteResponses(array $overrides = []): array
    {
        $items = YearlyQuestionItem::with('question.options')
            ->where('yearly_questionnaire_id', $this->questionnaire->id)
            ->whereHas('question', fn($q) => $q->where('is_active', true))
            ->get();

        $responses = [];
        foreach ($items as $item) {
            $val = 'Y';
            if ($item->question && $item->question->options->isNotEmpty()) {
                $yOption = $item->question->options->firstWhere('value', 'Y');
                $val = $yOption ? $yOption->value : $item->question->options->first()->value;
            }
            if (isset($overrides[$item->id])) {
                $val = $overrides[$item->id];
            }
            $responses[] = [
                'question_item_id' => $item->id,
                'answer' => $val,
            ];
        }
        return $responses;
    }

    /**
     * T1: Survei dengan semua indikator sehat -> tidak ada kasus intervensi yang dibuka.
     */
    public function test_survey_all_healthy_creates_no_intervention_cases(): void
    {
        Sanctum::actingAs($this->kader);

        $nik = '320416' . random_int(1000000000, 9999999999);
        $responses = $this->buildCompleteResponses([
            $this->itemHypertension->id => 'Y',
            $this->itemSmoke->id => 'Y',
        ]);

        $res = $this->postJson('/api/kader/surveys', [
            'questionnaire_id' => $this->questionnaire->id,
            'respondent' => [
                'nik' => $nik,
                'no_kk' => '320416' . random_int(1000000000, 9999999999),
                'nama' => 'Budi Sehat',
                'umur' => 30,
                'gender' => 'L',
                'rt' => '01',
                'rw' => '02',
                'alamat' => 'Desa A',
            ],
            'responses' => $responses,
        ]);

        $res->assertCreated();
        $surveyId = $res->json('survey_id');

        $this->assertDatabaseHas('summary_surveys', [
            'survey_id' => $surveyId,
            'is_healthy' => 1,
            'status' => 'SUBMITTED',
        ]);

        $this->assertEquals(0, InterventionCase::where('latest_survey_id', $surveyId)->count());
    }

    /**
     * T2: Survei dengan 2 indikator gagal -> 2 kasus OPEN dibuka otomatis untuk kader.
     */
    public function test_survey_with_unhealthy_indicators_automatically_opens_cases(): void
    {
        Sanctum::actingAs($this->kader);

        $nik = '320416' . random_int(1000000000, 9999999999);
        $responses = $this->buildCompleteResponses([
            $this->itemHypertension->id => 'N', // Tidak berobat teratur = gagal
            $this->itemSmoke->id => 'N', // Merokok = gagal
        ]);

        $res = $this->postJson('/api/kader/surveys', [
            'questionnaire_id' => $this->questionnaire->id,
            'respondent' => [
                'nik' => $nik,
                'no_kk' => '320416' . random_int(1000000000, 9999999999),
                'nama' => 'Budi Perlu Intervensi',
                'umur' => 35,
                'gender' => 'L',
                'rt' => '01',
                'rw' => '02',
                'alamat' => 'Desa A',
            ],
            'responses' => $responses,
        ]);

        $res->assertCreated();
        $surveyId = $res->json('survey_id');

        $cases = InterventionCase::where('latest_survey_id', $surveyId)->get();
        $this->assertGreaterThanOrEqual(2, $cases->count());

        $htCase = $cases->firstWhere('indicator_id', $this->indicatorHypertension->id);
        $smokeCase = $cases->firstWhere('indicator_id', $this->indicatorSmoke->id);

        $this->assertNotNull($htCase);
        $this->assertEquals('OPEN', $htCase->status);
        $this->assertEquals($this->kader->id, $htCase->assigned_kader_id);
        $this->assertEquals($this->faskesA->id, $htCase->puskesmas_id);
        $this->assertNotNull($htCase->open_key);

        $this->assertNotNull($smokeCase);
        $this->assertEquals('OPEN', $smokeCase->status);
    }

    /**
     * T6: Kader mencatat kunjungan dengan marks_done -> status kasus AWAITING_REASSESSMENT,
     * status kesehatan responden belum berubah sebelum penilaian ulang.
     */
    public function test_kader_records_visit_marks_done_sets_awaiting_reassessment(): void
    {
        Sanctum::actingAs($this->kader);

        $nik = '320416' . random_int(1000000000, 9999999999);
        $responses = $this->buildCompleteResponses([
            $this->itemHypertension->id => 'N',
            $this->itemSmoke->id => 'Y',
        ]);

        $res = $this->postJson('/api/kader/surveys', [
            'questionnaire_id' => $this->questionnaire->id,
            'respondent' => [
                'nik' => $nik,
                'no_kk' => '320416' . random_int(1000000000, 9999999999),
                'nama' => 'Pasien Kunjungan',
                'umur' => 40,
                'gender' => 'L',
                'rt' => '01',
                'rw' => '02',
                'alamat' => 'Desa A',
            ],
            'responses' => $responses,
        ]);

        $res->assertCreated();
        $surveyId = $res->json('survey_id');
        $case = InterventionCase::where('latest_survey_id', $surveyId)
            ->where('indicator_id', $this->indicatorHypertension->id)
            ->firstOrFail();

        // 1. Jadwalkan
        $scheduleRes = $this->postJson("/api/kader/interventions/cases/{$case->id}/schedule", [
            'scheduled_at' => now()->addDays(2)->toDateTimeString(),
        ]);
        $scheduleRes->assertOk();
        $case->refresh();
        $this->assertEquals('SCHEDULED', $case->status);

        // 2. Catat kunjungan dengan marks_done
        $visitRes = $this->postJson("/api/kader/interventions/cases/{$case->id}/visits", [
            'visited_at' => now()->toDateTimeString(),
            'activity_type' => 'EDUKASI',
            'topic' => 'Edukasi Minum Obat Hipertensi',
            'result_notes' => 'Pasien berkomitmen minum obat teratur setiap hari.',
            'marks_done' => true,
        ]);
        $visitRes->assertOk();

        $case->refresh();
        $this->assertEquals('AWAITING_REASSESSMENT', $case->status);

        // Pastikan summary survei tetap tidak sehat
        $this->assertDatabaseHas('summary_surveys', [
            'survey_id' => $surveyId,
            'is_healthy' => 0,
        ]);
    }

    /**
     * T7: Penilaian ulang (re-assessment) indikator -> indikator dinilai sehat,
     * status kasus RESOLVED, DynamicScoringEngine memindahkan is_latest ke survei penilaian ulang.
     */
    public function test_reassessment_resolves_case_and_updates_health_status(): void
    {
        Sanctum::actingAs($this->kader);

        $nik = '320416' . random_int(1000000000, 9999999999);
        $responses = $this->buildCompleteResponses([
            $this->itemHypertension->id => 'N',
            $this->itemSmoke->id => 'Y',
        ]);

        $res = $this->postJson('/api/kader/surveys', [
            'questionnaire_id' => $this->questionnaire->id,
            'respondent' => [
                'nik' => $nik,
                'no_kk' => '320416' . random_int(1000000000, 9999999999),
                'nama' => 'Pasien Reassessment',
                'umur' => 45,
                'gender' => 'L',
                'rt' => '01',
                'rw' => '02',
                'alamat' => 'Desa A',
            ],
            'responses' => $responses,
        ]);

        $res->assertCreated();
        $surveyId = $res->json('survey_id');
        $case = InterventionCase::where('latest_survey_id', $surveyId)
            ->where('indicator_id', $this->indicatorHypertension->id)
            ->firstOrFail();

        // Kirim penilaian ulang: sekarang berobat teratur ('Y')
        $reassessRes = $this->postJson("/api/kader/interventions/cases/{$case->id}/reassess", [
            'responses' => [
                ['question_item_id' => $this->itemHypertension->id, 'answer' => 'Y'],
            ],
        ]);

        $reassessRes->assertOk();
        $newSurveyId = $reassessRes->json('survey_id');

        $case->refresh();
        $this->assertEquals('RESOLVED', $case->status);
        $this->assertNull($case->open_key); // open_key dikosongkan agar slot kasus bersih
        $this->assertEquals($newSurveyId, $case->resolved_by_survey_id);

        // Survei penilaian ulang menjadi is_latest = 1 dan sehat
        $this->assertDatabaseHas('summary_surveys', [
            'survey_id' => $newSurveyId,
            'is_latest' => 1,
            'is_healthy' => 1,
        ]);

        // Survei induk lama menjadi is_latest = 0
        $this->assertDatabaseHas('summary_surveys', [
            'survey_id' => $surveyId,
            'is_latest' => 0,
        ]);
    }

    /**
     * T8: Revisi survei oleh kader (PUT):
     * NIK/KK tidak boleh diubah (422), alasan wajib, before/after snapshot disimpan,
     * dan kasus ditutup CORRECTED jika indikator gagal menjadi sehat karena koreksi.
     */
    public function test_kader_survey_revision_flow(): void
    {
        Sanctum::actingAs($this->kader);

        $nik = '320416' . random_int(1000000000, 9999999999);
        $noKk = '320416' . random_int(1000000000, 9999999999);

        $initialResponses = $this->buildCompleteResponses([
            $this->itemHypertension->id => 'N',
            $this->itemSmoke->id => 'Y',
        ]);

        $res = $this->postJson('/api/kader/surveys', [
            'questionnaire_id' => $this->questionnaire->id,
            'respondent' => [
                'nik' => $nik,
                'no_kk' => $noKk,
                'nama' => 'Pasien Salah Input',
                'umur' => 50,
                'gender' => 'L',
                'rt' => '01',
                'rw' => '02',
                'alamat' => 'Desa A',
            ],
            'responses' => $initialResponses,
        ]);

        $res->assertCreated();
        $surveyId = $res->json('survey_id');
        $case = InterventionCase::where('latest_survey_id', $surveyId)
            ->where('indicator_id', $this->indicatorHypertension->id)
            ->firstOrFail();
        $this->assertEquals('OPEN', $case->status);

        // 1. Coba ubah NIK -> Ditolak 422
        $failRes = $this->putJson("/api/kader/surveys/{$surveyId}", [
            'revision_reason' => 'Koreksi NIK',
            'respondent' => [
                'nik' => '9999999999999999',
                'no_kk' => $noKk,
                'nama' => 'Pasien Salah Input',
                'umur' => 50,
                'gender' => 'L',
                'rt' => '01',
                'rw' => '02',
                'alamat' => 'Desa A',
            ],
            'responses' => $initialResponses,
        ]);
        $failRes->assertStatus(422);

        // 2. Koreksi jawaban yang benar dengan NIK/KK tetap sama
        $correctedResponses = $this->buildCompleteResponses([
            $this->itemHypertension->id => 'Y',
            $this->itemSmoke->id => 'Y',
        ]);

        $successRes = $this->putJson("/api/kader/surveys/{$surveyId}", [
            'revision_reason' => 'Kader salah klik, responden sebenarnya berobat teratur.',
            'respondent' => [
                'nik' => $nik,
                'no_kk' => $noKk,
                'nama' => 'Pasien Salah Input',
                'umur' => 50,
                'gender' => 'L',
                'rt' => '01',
                'rw' => '02',
                'alamat' => 'Desa A',
            ],
            'responses' => $correctedResponses,
        ]);
        $successRes->assertOk();

        // Cek snapshot revision tercatat
        $this->assertDatabaseHas('trx_survey_revisions', [
            'survey_id' => $surveyId,
            'revision_no' => 1,
            'edited_by' => $this->kader->id,
        ]);

        // Kasus ditutup sebagai CORRECTED (bukan RESOLVED, agar audit akurat)
        $case->refresh();
        $this->assertEquals('CORRECTED', $case->status);
    }

    /**
     * T9: Monitoring puskesmas terisolasi hanya pada kasus di faskes miliknya,
     * reassign kader, dan batalkan (cancel) kasus dengan alasan.
     */
    public function test_puskesmas_monitoring_scope_and_actions(): void
    {
        $hhA = Household::firstOrCreate(['no_kk' => '3204169990001111'], ['village_id' => $this->villageA->id, 'head_of_family_name' => 'Kepala A']);
        $respA = Respondent::firstOrCreate(['nik' => '3204169990001111'], ['household_id' => $hhA->id, 'name' => 'Resp A']);

        $hhB = Household::firstOrCreate(['no_kk' => '3204169990002222'], ['village_id' => $this->villageA->id, 'head_of_family_name' => 'Kepala B']);
        $respB = Respondent::firstOrCreate(['nik' => '3204169990002222'], ['household_id' => $hhB->id, 'name' => 'Resp B']);

        $surveyA = Survey::create([
            'yearly_questionnaire_id' => $this->questionnaire->id,
            'respondent_id' => $respA->id,
            'surveyor_user_id' => $this->kader->id,
            'period_id' => $this->period->id,
            'age_at_survey' => 30,
            'status' => 'SUBMITTED',
            'survey_type' => 'PRIMARY',
        ]);

        $surveyB = Survey::create([
            'yearly_questionnaire_id' => $this->questionnaire->id,
            'respondent_id' => $respB->id,
            'surveyor_user_id' => $this->kader->id,
            'period_id' => $this->period->id,
            'age_at_survey' => 30,
            'status' => 'SUBMITTED',
            'survey_type' => 'PRIMARY',
        ]);

        // Buat kasus di Puskesmas A
        $caseA = InterventionCase::create([
            'respondent_id' => $respA->id,
            'household_id' => $hhA->id,
            'period_id' => $this->period->id,
            'indicator_id' => $this->indicatorHypertension->id,
            'source_survey_id' => $surveyA->id,
            'latest_survey_id' => $surveyA->id,
            'assigned_kader_id' => $this->kader->id,
            'puskesmas_id' => $this->faskesA->id,
            'status' => 'OPEN',
            'open_key' => 'unique-case-a',
        ]);

        // Buat kasus di Puskesmas B
        $caseB = InterventionCase::create([
            'respondent_id' => $respB->id,
            'household_id' => $hhB->id,
            'period_id' => $this->period->id,
            'indicator_id' => $this->indicatorHypertension->id,
            'source_survey_id' => $surveyB->id,
            'latest_survey_id' => $surveyB->id,
            'assigned_kader_id' => null,
            'puskesmas_id' => $this->faskesB->id,
            'status' => 'OPEN',
            'open_key' => 'unique-case-b',
        ]);

        Sanctum::actingAs($this->puskesmasUser); // Puskesmas A

        // 1. List cases: hanya melihat kasus Puskesmas A
        $listRes = $this->getJson('/api/interventions/cases');
        $listRes->assertOk();
        $caseIds = collect($listRes->json('data'))->pluck('id')->all();
        $this->assertContains($caseA->id, $caseIds);
        $this->assertNotContains($caseB->id, $caseIds);

        // 2. Reassign kader dalam Puskesmas A
        $reassignRes = $this->postJson("/api/interventions/cases/{$caseA->id}/reassign", [
            'kader_id' => $this->kaderOther->id,
        ]);
        $reassignRes->assertOk();
        $caseA->refresh();
        $this->assertEquals($this->kaderOther->id, $caseA->assigned_kader_id);

        // 3. Batalkan kasus tanpa alasan -> Ditolak 422
        $cancelFail = $this->postJson("/api/interventions/cases/{$caseA->id}/cancel", ['reason' => '']);
        $cancelFail->assertStatus(422);

        // 4. Batalkan kasus dengan alasan valid
        $cancelSuccess = $this->postJson("/api/interventions/cases/{$caseA->id}/cancel", [
            'reason' => 'Responden pindah domisili ke luar wilayah.',
        ]);
        $cancelSuccess->assertOk();
        $caseA->refresh();
        $this->assertEquals('CANCELLED', $caseA->status);
        $this->assertNull($caseA->open_key);
    }

    /**
     * T10: Database survei records list & VOID:
     * Admin/puskesmas dapat membatalkan (VOID) survei yang salah responden.
     */
    public function test_survey_database_and_void_action(): void
    {
        Sanctum::actingAs($this->kader);

        $nik = '320416' . random_int(1000000000, 9999999999);
        $responses = $this->buildCompleteResponses([
            $this->itemHypertension->id => 'N',
            $this->itemSmoke->id => 'Y',
        ]);

        $res = $this->postJson('/api/kader/surveys', [
            'questionnaire_id' => $this->questionnaire->id,
            'respondent' => [
                'nik' => $nik,
                'no_kk' => '320416' . random_int(1000000000, 9999999999),
                'nama' => 'Pasien Void Test',
                'umur' => 30,
                'gender' => 'L',
                'rt' => '01',
                'rw' => '02',
                'alamat' => 'Desa A',
            ],
            'responses' => $responses,
        ]);

        $res->assertCreated();
        $surveyId = $res->json('survey_id');

        // Admin lihat records Database Survei
        Sanctum::actingAs($this->adminUser);

        $dbList = $this->getJson('/api/surveys/records');
        $dbList->assertOk();

        $detailRes = $this->getJson("/api/surveys/records/{$surveyId}");
        $detailRes->assertOk();
        $this->assertEquals('Pasien Void Test', $detailRes->json('data.respondent.name'));

        // Admin melakukan VOID
        $voidRes = $this->postJson("/api/surveys/records/{$surveyId}/void", [
            'reason' => 'Salah input identitas NIK dan nama responden.',
        ]);
        $voidRes->assertOk();

        $this->assertDatabaseHas('trx_surveys', [
            'id' => $surveyId,
            'status' => 'VOID',
            'void_reason' => 'Salah input identitas NIK dan nama responden.',
        ]);

        // Kasus terkait survei tersebut dibatalkan
        $activeCases = InterventionCase::where('source_survey_id', $surveyId)
            ->whereIn('status', ['OPEN', 'SCHEDULED', 'IN_PROGRESS'])
            ->count();
        $this->assertEquals(0, $activeCases);
    }
}
