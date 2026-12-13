<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Add demographic fields to mstr_respondents
        Schema::table('mstr_respondents', function (Blueprint $table) {
            if (!Schema::hasColumn('mstr_respondents', 'education')) {
                $table->string('education', 100)->nullable()->after('gender');
            }
            if (!Schema::hasColumn('mstr_respondents', 'occupation')) {
                $table->string('occupation', 100)->nullable()->after('education');
            }
        });

        // 2. Add surveyor_role to trx_surveys
        Schema::table('trx_surveys', function (Blueprint $table) {
            if (!Schema::hasColumn('trx_surveys', 'surveyor_role')) {
                $table->string('surveyor_role', 50)->default('KADER')->nullable()->after('surveyor_user_id');
            }
        });

        DB::transaction(function () {
            $now = Carbon::now();

            // 3. Update min_age rules according to PHS 2026 standards
            // Pertanyaan tensi & gula darah: usia >= 15 tahun
            DB::table('mstr_questions')->whereIn('code', ['PHS-201', 'PHS-202', 'PHS-203'])->update([
                'min_age' => 15,
                'max_age' => null,
                'updated_at' => $now,
            ]);

            // Pertanyaan aktivitas fisik, cuci tangan, buah & sayur, merokok: usia >= 10 tahun
            DB::table('mstr_questions')->whereIn('code', ['PHS-204', 'PHS-205', 'PHS-206', 'PHS-207', 'PHS-208'])->update([
                'min_age' => 10,
                'max_age' => null,
                'updated_at' => $now,
            ]);

            // 4. Ensure PHS-201-LOC exists (Lokasi Cek Tekanan Darah)
            $qTensi = DB::table('mstr_questions')->where('code', 'PHS-201')->first();
            $locTensi = DB::table('mstr_questions')->where('code', 'PHS-201-LOC')->first();

            if (!$locTensi && $qTensi) {
                $locTensiId = DB::table('mstr_questions')->insertGetId([
                    'code' => 'PHS-201-LOC',
                    'indicator' => null,
                    'indicator_id' => null,
                    'parent_question_id' => $qTensi->id,
                    'question_text' => 'Jika Ya, dimana anda melakukan Cek Tekanan Darah?',
                    'help_text' => 'Pilih fasilitas atau tempat pemeriksaan tensi darah terakhir.',
                    'input_type' => 'RADIO',
                    'min_age' => 15,
                    'max_age' => null,
                    'is_active' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                $optionsLoc = [
                    ['label' => 'Mandiri/ Sendiri', 'value' => 'MANDIRI', 'sort_order' => 1],
                    ['label' => 'Posyandu/ Posbindu', 'value' => 'POSYANDU', 'sort_order' => 2],
                    ['label' => 'Puskesmas', 'value' => 'PUSKESMAS', 'sort_order' => 3],
                    ['label' => 'Fasilitas kesehatan lainnya', 'value' => 'FASKES_LAIN', 'sort_order' => 4],
                    ['label' => 'Sekolah', 'value' => 'SEKOLAH', 'sort_order' => 5],
                    ['label' => 'Yang lain', 'value' => 'LAINNYA', 'sort_order' => 6],
                ];

                foreach ($optionsLoc as $opt) {
                    $opt['question_id'] = $locTensiId;
                    $opt['created_at'] = $now;
                    $opt['updated_at'] = $now;
                    DB::table('mstr_question_options')->insert($opt);
                }
            } else if ($locTensi && $qTensi) {
                $locTensiId = $locTensi->id;
            } else {
                $locTensiId = null;
            }

            // 5. Ensure PHS-208-DUR exists (Durasi Berhenti Merokok)
            $qMerokokPernah = DB::table('mstr_questions')->where('code', 'PHS-208')->first();
            $durMerokok = DB::table('mstr_questions')->where('code', 'PHS-208-DUR')->first();

            if (!$durMerokok && $qMerokokPernah) {
                $durMerokokId = DB::table('mstr_questions')->insertGetId([
                    'code' => 'PHS-208-DUR',
                    'indicator' => null,
                    'indicator_id' => null,
                    'parent_question_id' => $qMerokokPernah->id,
                    'question_text' => 'Sudah berapa lama anda berhenti merokok?',
                    'help_text' => 'Lama waktu sejak terakhir kali aktif merokok.',
                    'input_type' => 'RADIO',
                    'min_age' => 10,
                    'max_age' => null,
                    'is_active' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                $optionsDur = [
                    ['label' => '1 - 6 Bulan', 'value' => '1_6_BULAN', 'sort_order' => 1],
                    ['label' => '7 bulan - 1 tahun', 'value' => '7_12_BULAN', 'sort_order' => 2],
                    ['label' => 'Lebih dari 1 tahun', 'value' => 'LEBIH_1_TAHUN', 'sort_order' => 3],
                ];

                foreach ($optionsDur as $opt) {
                    $opt['question_id'] = $durMerokokId;
                    $opt['created_at'] = $now;
                    $opt['updated_at'] = $now;
                    DB::table('mstr_question_options')->insert($opt);
                }
            } else if ($durMerokok && $qMerokokPernah) {
                $durMerokokId = $durMerokok->id;
            } else {
                $durMerokokId = null;
            }

            // 6. Link new questions to active questionnaires & sections
            $questionnaires = DB::table('mstr_yearly_questionnaires')->get();
            foreach ($questionnaires as $questionnaire) {
                // Section 1: PTM
                $secPtm = DB::table('mstr_sections')
                    ->where('yearly_questionnaire_id', $questionnaire->id)
                    ->where('title', 'like', '%PTM%')
                    ->first();

                // Section 4: Merokok
                $secRokok = DB::table('mstr_sections')
                    ->where('yearly_questionnaire_id', $questionnaire->id)
                    ->where('title', 'like', '%Merokok%')
                    ->first();

                // Add PHS-201-LOC item
                if ($locTensiId) {
                    $existingItemLoc = DB::table('mstr_yearly_question_items')
                        ->where('yearly_questionnaire_id', $questionnaire->id)
                        ->where('question_id', $locTensiId)
                        ->first();

                    if (!$existingItemLoc) {
                        $parentItem = DB::table('mstr_yearly_question_items')
                            ->where('yearly_questionnaire_id', $questionnaire->id)
                            ->where('question_id', $qTensi->id)
                            ->first();

                        $sortOrder = $parentItem ? ($parentItem->sort_order + 1) : 3;

                        $itemLocId = DB::table('mstr_yearly_question_items')->insertGetId([
                            'yearly_questionnaire_id' => $questionnaire->id,
                            'question_id' => $locTensiId,
                            'section_id' => $secPtm?->id,
                            'parent_item_id' => $parentItem?->id,
                            'sort_order' => $sortOrder,
                            'is_mandatory' => 0,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);

                        if ($parentItem) {
                            DB::table('mstr_question_dependencies')->insert([
                                'question_item_id' => $itemLocId,
                                'depends_on_item_id' => $parentItem->id,
                                'operator' => 'EQUALS',
                                'trigger_values' => json_encode(['Y']),
                                'action' => 'SHOW',
                                'logic_group' => 'AND',
                                'created_at' => $now,
                                'updated_at' => $now,
                            ]);
                        }
                    }
                }

                // Add PHS-208-DUR item
                if ($durMerokokId) {
                    $existingItemDur = DB::table('mstr_yearly_question_items')
                        ->where('yearly_questionnaire_id', $questionnaire->id)
                        ->where('question_id', $durMerokokId)
                        ->first();

                    if (!$existingItemDur) {
                        $parentItemMerokok = DB::table('mstr_yearly_question_items')
                            ->where('yearly_questionnaire_id', $questionnaire->id)
                            ->where('question_id', $qMerokokPernah->id)
                            ->first();

                        $sortOrder = $parentItemMerokok ? ($parentItemMerokok->sort_order + 1) : 10;

                        $itemDurId = DB::table('mstr_yearly_question_items')->insertGetId([
                            'yearly_questionnaire_id' => $questionnaire->id,
                            'question_id' => $durMerokokId,
                            'section_id' => $secRokok?->id,
                            'parent_item_id' => $parentItemMerokok?->id,
                            'sort_order' => $sortOrder,
                            'is_mandatory' => 0,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);

                        if ($parentItemMerokok) {
                            DB::table('mstr_question_dependencies')->insert([
                                'question_item_id' => $itemDurId,
                                'depends_on_item_id' => $parentItemMerokok->id,
                                'operator' => 'EQUALS',
                                'trigger_values' => json_encode(['YA']),
                                'action' => 'SHOW',
                                'logic_group' => 'AND',
                                'created_at' => $now,
                                'updated_at' => $now,
                            ]);
                        }
                    }
                }
            }

            // 7. Update Scoring Configs to ALL_OR_NOTHING & Binary Tiers (Sehat vs Tidak Sehat)
            DB::table('mstr_scoring_configs')->update([
                'calculation_method' => 'ALL_OR_NOTHING',
                'name' => DB::raw("CONCAT('Standar PHS ', name)"),
                'updated_at' => $now,
            ]);

            $configs = DB::table('mstr_scoring_configs')->get();
            foreach ($configs as $cfg) {
                // Remove intermediate Pra-Sehat tier
                DB::table('mstr_scoring_tiers')
                    ->where('scoring_config_id', $cfg->id)
                    ->where('tier_code', 'PRA_SEHAT')
                    ->delete();

                // Upsert SEHAT
                $sehat = DB::table('mstr_scoring_tiers')
                    ->where('scoring_config_id', $cfg->id)
                    ->where('tier_code', 'SEHAT')
                    ->first();

                if ($sehat) {
                    DB::table('mstr_scoring_tiers')->where('id', $sehat->id)->update([
                        'tier_label' => 'Perilaku Hidup Sehat',
                        'min_score' => 1.0000,
                        'max_score' => 1.0000,
                        'color_hex' => '#10b981',
                        'badge_tone' => 'success',
                        'needs_intervention' => 0,
                        'updated_at' => $now,
                    ]);
                } else {
                    DB::table('mstr_scoring_tiers')->insert([
                        'scoring_config_id' => $cfg->id,
                        'tier_code' => 'SEHAT',
                        'tier_label' => 'Perilaku Hidup Sehat',
                        'min_score' => 1.0000,
                        'max_score' => 1.0000,
                        'color_hex' => '#10b981',
                        'badge_tone' => 'success',
                        'needs_intervention' => 0,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }

                // Upsert TIDAK_SEHAT
                $tidakSehat = DB::table('mstr_scoring_tiers')
                    ->where('scoring_config_id', $cfg->id)
                    ->where('tier_code', 'TIDAK_SEHAT')
                    ->first();

                if ($tidakSehat) {
                    DB::table('mstr_scoring_tiers')->where('id', $tidakSehat->id)->update([
                        'tier_label' => 'Perilaku Hidup Tidak Sehat',
                        'min_score' => 0.0000,
                        'max_score' => 0.9999,
                        'color_hex' => '#ef4444',
                        'badge_tone' => 'danger',
                        'needs_intervention' => 1,
                        'updated_at' => $now,
                    ]);
                } else {
                    DB::table('mstr_scoring_tiers')->insert([
                        'scoring_config_id' => $cfg->id,
                        'tier_code' => 'TIDAK_SEHAT',
                        'tier_label' => 'Perilaku Hidup Tidak Sehat',
                        'min_score' => 0.0000,
                        'max_score' => 0.9999,
                        'color_hex' => '#ef4444',
                        'badge_tone' => 'danger',
                        'needs_intervention' => 1,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }

            // 8. Safely Clean Up Duplicate Puskesmas: PKM-RANCAMALAKAENDAH -> 1000519326
            $duplicate = DB::table('mstr_faskes')->where('code', 'PKM-RANCAMALAKAENDAH')->first();
            $official = DB::table('mstr_faskes')->where('code', '1000519326')->first();

            if ($duplicate && $official) {
                // Reassign any users/kader
                DB::table('users')->where('puskesmas_id', $duplicate->id)->update([
                    'puskesmas_id' => $official->id,
                ]);

                // Reassign any faskes villages
                $dupVillages = DB::table('mstr_faskes_villages')->where('faskes_id', $duplicate->id)->get();
                foreach ($dupVillages as $dv) {
                    $existsInOfficial = DB::table('mstr_faskes_villages')
                        ->where('faskes_id', $official->id)
                        ->where('village_id', $dv->village_id)
                        ->exists();

                    if (!$existsInOfficial) {
                        DB::table('mstr_faskes_villages')->insert([
                            'faskes_id' => $official->id,
                            'village_id' => $dv->village_id,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }

                // Delete relations from duplicate
                DB::table('mstr_faskes_villages')->where('faskes_id', $duplicate->id)->delete();

                // Delete duplicate faskes
                DB::table('mstr_faskes')->where('id', $duplicate->id)->delete();
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('trx_surveys', function (Blueprint $table) {
            if (Schema::hasColumn('trx_surveys', 'surveyor_role')) {
                $table->dropColumn('surveyor_role');
            }
        });

        Schema::table('mstr_respondents', function (Blueprint $table) {
            if (Schema::hasColumn('mstr_respondents', 'education')) {
                $table->dropColumn('education');
            }
            if (Schema::hasColumn('mstr_respondents', 'occupation')) {
                $table->dropColumn('occupation');
            }
        });
    }
};
