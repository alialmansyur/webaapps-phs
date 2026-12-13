<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::transaction(function () {
            $now = Carbon::now();

            // 1. Ensure PHS-207 exists and is configured
            $q207 = DB::table('mstr_questions')->where('code', 'PHS-207')->first();
            if ($q207) {
                DB::table('mstr_questions')->where('id', $q207->id)->update([
                    'question_text' => 'Apakah saat ini anda perokok aktif?',
                    'help_text' => 'Perokok aktif adalah yang saat ini masih merokok rutin setiap hari atau berkala.',
                    'min_age' => 10,
                    'is_active' => 1,
                    'updated_at' => $now,
                ]);
            }

            // 2. Ensure PHS-208 exists and parents to PHS-207
            $q208 = DB::table('mstr_questions')->where('code', 'PHS-208')->first();
            if ($q208 && $q207) {
                DB::table('mstr_questions')->where('id', $q208->id)->update([
                    'parent_question_id' => $q207->id,
                    'question_text' => 'Bila tidak, Apakah anda pernah merokok?',
                    'help_text' => 'Riwayat kebiasaan merokok di masa lalu bagi yang saat ini bukan perokok aktif.',
                    'min_age' => 10,
                    'is_active' => 1,
                    'updated_at' => $now,
                ]);
            }

            // 3. Ensure PHS-208-DUR exists and parents to PHS-208
            $qDur = DB::table('mstr_questions')->where('code', 'PHS-208-DUR')->first();
            if (!$qDur) {
                $durId = DB::table('mstr_questions')->insertGetId([
                    'code' => 'PHS-208-DUR',
                    'indicator' => null,
                    'indicator_id' => null,
                    'parent_question_id' => $q208?->id,
                    'question_text' => 'Sudah berapa lama anda berhenti merokok?',
                    'help_text' => 'Pilih lama waktu sejak terakhir kali aktif merokok.',
                    'input_type' => 'RADIO',
                    'min_age' => 10,
                    'max_age' => null,
                    'is_active' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            } else {
                $durId = $qDur->id;
                DB::table('mstr_questions')->where('id', $durId)->update([
                    'parent_question_id' => $q208?->id,
                    'question_text' => 'Sudah berapa lama anda berhenti merokok?',
                    'help_text' => 'Pilih lama waktu sejak terakhir kali aktif merokok.',
                    'input_type' => 'RADIO',
                    'min_age' => 10,
                    'max_age' => null,
                    'is_active' => 1,
                    'updated_at' => $now,
                ]);
            }

            // Ensure options for PHS-208-DUR
            DB::table('mstr_question_options')->where('question_id', $durId)->delete();
            DB::table('mstr_question_options')->insert([
                [
                    'question_id' => $durId,
                    'label' => '1 - 6 Bulan',
                    'value' => '1_6_BULAN',
                    'sort_order' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                [
                    'question_id' => $durId,
                    'label' => '7 bulan – 1 tahun',
                    'value' => '7_12_BULAN',
                    'sort_order' => 2,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                [
                    'question_id' => $durId,
                    'label' => 'Lebih dari 1 tahun',
                    'value' => 'LEBIH_1_TAHUN',
                    'sort_order' => 3,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
            ]);

            // 4. Update Questionnaire Items & Multi-level Dependencies
            $questionnaires = DB::table('mstr_yearly_questionnaires')->get();
            foreach ($questionnaires as $questionnaire) {
                $item207 = DB::table('mstr_yearly_question_items')
                    ->where('yearly_questionnaire_id', $questionnaire->id)
                    ->where('question_id', $q207?->id)
                    ->first();

                $item208 = DB::table('mstr_yearly_question_items')
                    ->where('yearly_questionnaire_id', $questionnaire->id)
                    ->where('question_id', $q208?->id)
                    ->first();

                if ($item207 && $item208) {
                    // Update Item 208
                    DB::table('mstr_yearly_question_items')
                        ->where('id', $item208->id)
                        ->update([
                            'parent_item_id' => $item207->id,
                            'is_mandatory' => 0,
                            'updated_at' => $now,
                        ]);

                    // Dependency for 208: Depends on 207 == 'Tidak' (trigger values: Y, TIDAK, Tidak)
                    DB::table('mstr_question_dependencies')
                        ->where('question_item_id', $item208->id)
                        ->delete();

                    DB::table('mstr_question_dependencies')->insert([
                        'question_item_id' => $item208->id,
                        'depends_on_item_id' => $item207->id,
                        'operator' => 'EQUALS',
                        'trigger_values' => json_encode(['Y', 'TIDAK', 'Tidak']),
                        'action' => 'SHOW',
                        'logic_group' => 'AND',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);

                    // Item for PHS-208-DUR
                    $itemDur = DB::table('mstr_yearly_question_items')
                        ->where('yearly_questionnaire_id', $questionnaire->id)
                        ->where('question_id', $durId)
                        ->first();

                    $sortDur = $item208->sort_order + 1;

                    if (!$itemDur) {
                        $itemDurId = DB::table('mstr_yearly_question_items')->insertGetId([
                            'yearly_questionnaire_id' => $questionnaire->id,
                            'question_id' => $durId,
                            'section_id' => $item208->section_id,
                            'parent_item_id' => $item208->id,
                            'sort_order' => $sortDur,
                            'is_mandatory' => 0,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    } else {
                        $itemDurId = $itemDur->id;
                        DB::table('mstr_yearly_question_items')
                            ->where('id', $itemDurId)
                            ->update([
                                'parent_item_id' => $item208->id,
                                'section_id' => $item208->section_id,
                                'sort_order' => $sortDur,
                                'is_mandatory' => 0,
                                'updated_at' => $now,
                            ]);
                    }

                    // Dependency for PHS-208-DUR: Depends on 208 == 'Ya' (trigger values: YA, Ya)
                    DB::table('mstr_question_dependencies')
                        ->where('question_item_id', $itemDurId)
                        ->delete();

                    DB::table('mstr_question_dependencies')->insert([
                        'question_item_id' => $itemDurId,
                        'depends_on_item_id' => $item208->id,
                        'operator' => 'EQUALS',
                        'trigger_values' => json_encode(['YA', 'Ya']),
                        'action' => 'SHOW',
                        'logic_group' => 'AND',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Reversible
    }
};
