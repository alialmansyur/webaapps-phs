<?php

namespace Database\Seeders;

use App\Models\Indicator;
use App\Models\IndicatorRule;
use App\Models\Period;
use App\Models\Question;
use App\Models\QuestionDependency;
use App\Models\ScoringConfig;
use App\Models\ScoringTier;
use App\Models\Section;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DynamicIksAndBranchingSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        DB::transaction(function () {
            $this->command?->info('1. Seeding master indicators...');
            $indicators = [
                'IND_TEKANAN_DARAH' => [
                    'name' => 'Pengukuran Tekanan Darah',
                    'short_name' => 'Tekanan Darah',
                    'description' => 'Pengukuran tekanan darah minimal 1 kali dalam 1 tahun untuk deteksi dini hipertensi.',
                    'default_weight' => 1.00,
                ],
                'IND_GULA_DARAH' => [
                    'name' => 'Pengukuran Gula Darah',
                    'short_name' => 'Gula Darah',
                    'description' => 'Pengukuran gula darah minimal 1 kali dalam 1 tahun untuk deteksi dini diabetes melitus.',
                    'default_weight' => 1.00,
                ],
                'IND_AKTIVITAS_FISIK' => [
                    'name' => 'Aktivitas Fisik',
                    'short_name' => 'Aktivitas Fisik',
                    'description' => 'Melakukan aktivitas fisik (olahraga) minimal 150 menit per minggu secara terus menerus.',
                    'default_weight' => 1.00,
                ],
                'IND_CUCI_TANGAN' => [
                    'name' => 'Cuci Tangan Pakai Sabun',
                    'short_name' => 'Cuci Tangan',
                    'description' => 'Mencuci tangan menggunakan sabun dan air mengalir atau hand sanitizer pada kondisi yang dianjurkan.',
                    'default_weight' => 1.00,
                ],
                'IND_BUAH_SAYUR' => [
                    'name' => 'Konsumsi Buah dan Sayur',
                    'short_name' => 'Buah & Sayur',
                    'description' => 'Mengonsumsi buah dan sayur minimal 3 porsi setiap hari.',
                    'default_weight' => 1.00,
                ],
                'IND_MEROKOK' => [
                    'name' => 'Tidak Merokok / Bebas Asap Rokok',
                    'short_name' => 'Bebas Rokok',
                    'description' => 'Tidak menjadi perokok aktif atau terhindar dari paparan rokok.',
                    'default_weight' => 1.00,
                ],
            ];

            $indicatorModels = [];
            foreach ($indicators as $code => $data) {
                $indicatorModels[$code] = Indicator::updateOrCreate(
                    ['code' => $code],
                    array_merge($data, ['is_active' => true])
                );
            }

            $this->command?->info('2. Linking questions to indicators and parent-child hierarchy...');
            // Question mappings
            $mappings = [
                // Active 2026 questions
                'PHS-201' => ['ind' => 'IND_TEKANAN_DARAH', 'parent' => null, 'help' => 'Pengukuran tensi oleh nakes, kader terlatih, atau mandiri.'],
                'PHS-202' => ['ind' => 'IND_GULA_DARAH', 'parent' => null, 'help' => 'Pemeriksaan gula darah puasa atau sewaktu 1 tahun terakhir.'],
                'PHS-203' => ['ind' => 'IND_GULA_DARAH', 'parent' => 'PHS-202', 'help' => 'Fasilitas tempat melakukan cek gula darah terakhir.'],
                'PHS-204' => ['ind' => 'IND_AKTIVITAS_FISIK', 'parent' => null, 'help' => 'Minimal 30 menit/hari atau 150 menit akumulasi/minggu.'],
                'PHS-205' => ['ind' => 'IND_CUCI_TANGAN', 'parent' => null, 'help' => 'Cuci tangan 6 langkah menggunakan air mengalir dan sabun.'],
                'PHS-206' => ['ind' => 'IND_BUAH_SAYUR', 'parent' => null, 'help' => 'Kombinasi sayur dan buah minimal 3 porsi/hari.'],
                'PHS-207' => ['ind' => 'IND_MEROKOK', 'parent' => null, 'help' => 'Perokok aktif adalah yang saat ini masih menghisap rokok rutin.'],
                'PHS-208' => ['ind' => 'IND_MEROKOK', 'parent' => 'PHS-207', 'help' => 'Riwayat kebiasaan merokok di masa lalu.'],

                // Inactive legacy questions
                'PHS-101' => ['ind' => 'IND_AKTIVITAS_FISIK', 'parent' => null, 'help' => null],
                'PHS-102' => ['ind' => 'IND_CUCI_TANGAN', 'parent' => null, 'help' => null],
                'PHS-103' => ['ind' => 'IND_BUAH_SAYUR', 'parent' => null, 'help' => null],
                'PHS-104' => ['ind' => 'IND_MEROKOK', 'parent' => null, 'help' => null],
                'PHS-105' => ['ind' => 'IND_TEKANAN_DARAH', 'parent' => null, 'help' => null],
                'PHS-106' => ['ind' => 'IND_GULA_DARAH', 'parent' => null, 'help' => null],
            ];

            $questionMap = Question::all()->keyBy('code');

            foreach ($mappings as $code => $cfg) {
                if ($questionMap->has($code)) {
                    $q = $questionMap->get($code);
                    $parentId = null;
                    if ($cfg['parent'] && $questionMap->has($cfg['parent'])) {
                        $parentId = $questionMap->get($cfg['parent'])->id;
                    }

                    $q->update([
                        'indicator_id' => $indicatorModels[$cfg['ind']]->id,
                        'parent_question_id' => $parentId,
                        'help_text' => $cfg['help'],
                    ]);
                }
            }

            $this->command?->info('3. Setting up questionnaire sections and question items...');
            $questionnaires = YearlyQuestionnaire::all();
            foreach ($questionnaires as $questionnaire) {
                // Create logical sections
                $secPtm = Section::firstOrCreate([
                    'yearly_questionnaire_id' => $questionnaire->id,
                    'title' => 'Pemeriksaan Kesehatan Berkala (PTM)',
                ], [
                    'description' => 'Pemeriksaan rutin tekanan darah dan gula darah minimal 1 tahun sekali.',
                    'sort_order' => 1,
                    'is_active' => true,
                ]);

                $secHigiene = Section::firstOrCreate([
                    'yearly_questionnaire_id' => $questionnaire->id,
                    'title' => 'Aktivitas Fisik & Perilaku Higiene',
                ], [
                    'description' => 'Kebiasaan olahraga teratur dan mencuci tangan dengan sabun.',
                    'sort_order' => 2,
                    'is_active' => true,
                ]);

                $secGizi = Section::firstOrCreate([
                    'yearly_questionnaire_id' => $questionnaire->id,
                    'title' => 'Konsumsi & Gizi Seimbang',
                ], [
                    'description' => 'Konsumsi sayur dan buah harian keluarga.',
                    'sort_order' => 3,
                    'is_active' => true,
                ]);

                $secRokok = Section::firstOrCreate([
                    'yearly_questionnaire_id' => $questionnaire->id,
                    'title' => 'Perilaku Merokok & Paparan Asap',
                ], [
                    'description' => 'Status kebiasaan merokok aktif dan riwayat konsumsi rokok.',
                    'sort_order' => 4,
                    'is_active' => true,
                ]);

                // Map items to sections
                $sectionItemMap = [
                    'PHS-201' => $secPtm->id,
                    'PHS-202' => $secPtm->id,
                    'PHS-203' => $secPtm->id,
                    'PHS-204' => $secHigiene->id,
                    'PHS-205' => $secHigiene->id,
                    'PHS-206' => $secGizi->id,
                    'PHS-207' => $secRokok->id,
                    'PHS-208' => $secRokok->id,
                ];

                $items = YearlyQuestionItem::where('yearly_questionnaire_id', $questionnaire->id)
                    ->with('question')
                    ->get();

                foreach ($items as $item) {
                    if ($item->question && isset($sectionItemMap[$item->question->code])) {
                        $item->update(['section_id' => $sectionItemMap[$item->question->code]]);
                    }
                }

                // 4. Seeding conditional branching dependencies:
                // - PHS-203 depends on PHS-202 = 'Y'
                // - PHS-208 depends on PHS-207 = 'Y' (Tidak perokok aktif)
                $item202 = $items->first(fn($it) => $it->question && $it->question->code === 'PHS-202');
                $item203 = $items->first(fn($it) => $it->question && $it->question->code === 'PHS-203');
                $item207 = $items->first(fn($it) => $it->question && $it->question->code === 'PHS-207');
                $item208 = $items->first(fn($it) => $it->question && $it->question->code === 'PHS-208');

                if ($item202 && $item203) {
                    QuestionDependency::firstOrCreate([
                        'question_item_id' => $item203->id,
                        'depends_on_item_id' => $item202->id,
                    ], [
                        'operator' => 'EQUALS',
                        'trigger_values' => ['Y'],
                        'action' => 'SHOW',
                        'logic_group' => 'AND',
                    ]);
                    $this->command?->info("   Branching rule added: PHS-203 SHOW when PHS-202 == 'Y'");
                }

                if ($item207 && $item208) {
                    $item208->update(['parent_item_id' => $item207->id, 'is_mandatory' => 0]);
                    QuestionDependency::firstOrCreate([
                        'question_item_id' => $item208->id,
                        'depends_on_item_id' => $item207->id,
                    ], [
                        'operator' => 'EQUALS',
                        'trigger_values' => ['Y', 'TIDAK', 'Tidak'],
                        'action' => 'SHOW',
                        'logic_group' => 'AND',
                    ]);
                    $this->command?->info("   Branching rule added: PHS-208 SHOW when PHS-207 == 'Tidak'");
                }

                $itemDur = $items->first(fn($it) => $it->question && $it->question->code === 'PHS-208-DUR');
                if ($item208 && $itemDur) {
                    $itemDur->update(['parent_item_id' => $item208->id, 'is_mandatory' => 0]);
                    QuestionDependency::firstOrCreate([
                        'question_item_id' => $itemDur->id,
                        'depends_on_item_id' => $item208->id,
                    ], [
                        'operator' => 'EQUALS',
                        'trigger_values' => ['YA', 'Ya'],
                        'action' => 'SHOW',
                        'logic_group' => 'AND',
                    ]);
                    $this->command?->info("   Branching rule added: PHS-208-DUR SHOW when PHS-208 == 'Ya'");
                }
            }

            $this->command?->info('4. Seeding scoring configs, tiers, and indicator rules...');
            $periods = Period::all();
            foreach ($periods as $period) {
                $scoringConfig = ScoringConfig::firstOrCreate([
                    'period_id' => $period->id,
                    'version' => '1.0',
                ], [
                    'name' => 'Standar IKS PHS Tahun ' . $period->year,
                    'calculation_method' => 'ALL_OR_NOTHING',
                    'aggregation_level' => 'INDIVIDUAL',
                    'is_published' => true,
                ]);

                // Create binary classification tiers (Sehat vs Tidak Sehat)
                $tiers = [
                    [
                        'tier_code' => 'SEHAT',
                        'tier_label' => 'Perilaku Hidup Sehat',
                        'min_score' => 1.0000,
                        'max_score' => 1.0000,
                        'color_hex' => '#10b981',
                        'badge_tone' => 'success',
                        'needs_intervention' => false,
                    ],
                    [
                        'tier_code' => 'TIDAK_SEHAT',
                        'tier_label' => 'Perilaku Hidup Tidak Sehat',
                        'min_score' => 0.0000,
                        'max_score' => 0.9999,
                        'color_hex' => '#ef4444',
                        'badge_tone' => 'danger',
                        'needs_intervention' => true,
                    ],
                ];

                foreach ($tiers as $tier) {
                    ScoringTier::firstOrCreate([
                        'scoring_config_id' => $scoringConfig->id,
                        'tier_code' => $tier['tier_code'],
                    ], $tier);
                }

                // Create indicator scoring rules from active questions
                $rules = [
                    [
                        'indicator_code' => 'IND_TEKANAN_DARAH',
                        'question_code' => 'PHS-201',
                        'target_min_age' => 15,
                        'target_max_age' => null,
                        'weight' => 1.00,
                        'passing_values' => ['Y'],
                    ],
                    [
                        'indicator_code' => 'IND_GULA_DARAH',
                        'question_code' => 'PHS-202',
                        'target_min_age' => 15,
                        'target_max_age' => null,
                        'weight' => 1.00,
                        'passing_values' => ['Y'],
                    ],
                    [
                        'indicator_code' => 'IND_AKTIVITAS_FISIK',
                        'question_code' => 'PHS-204',
                        'target_min_age' => 10,
                        'target_max_age' => null,
                        'weight' => 1.00,
                        'passing_values' => ['Y'],
                    ],
                    [
                        'indicator_code' => 'IND_CUCI_TANGAN',
                        'question_code' => 'PHS-205',
                        'target_min_age' => 10,
                        'target_max_age' => null,
                        'weight' => 1.00,
                        'passing_values' => ['Y'],
                    ],
                    [
                        'indicator_code' => 'IND_BUAH_SAYUR',
                        'question_code' => 'PHS-206',
                        'target_min_age' => 10,
                        'target_max_age' => null,
                        'weight' => 1.00,
                        'passing_values' => ['Y'],
                    ],
                    [
                        'indicator_code' => 'IND_MEROKOK',
                        'question_code' => 'PHS-207',
                        'target_min_age' => 10,
                        'target_max_age' => null,
                        'weight' => 1.00,
                        // In PHS-207: Option 'Tidak' has value 'Y' (non-smoker / healthy)
                        'passing_values' => ['Y'],
                    ],
                ];
                ];

                foreach ($rules as $r) {
                    $ind = $indicatorModels[$r['indicator_code']] ?? null;
                    $qst = $questionMap->get($r['question_code']) ?? null;

                    if ($ind && $qst) {
                        IndicatorRule::firstOrCreate([
                            'scoring_config_id' => $scoringConfig->id,
                            'indicator_id' => $ind->id,
                            'question_id' => $qst->id,
                        ], [
                            'target_min_age' => $r['target_min_age'],
                            'target_max_age' => $r['target_max_age'],
                            'target_gender' => 'ALL',
                            'weight' => $r['weight'],
                            'passing_rule_type' => 'VALUE_IN',
                            'passing_values' => $r['passing_values'],
                        ]);
                    }
                }
            }

            $this->command?->info('Dynamic IKS & Branching Seeder completed successfully!');
        });
    }
}
