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

            // 1. Update question texts, help texts, and min_age
            // Q2 Sub-pertanyaan Cek Gula
            DB::table('mstr_questions')
                ->where('code', 'PHS-203')
                ->update([
                    'question_text' => 'Jika Ya, dimana anda melakukan cek gula?',
                    'help_text' => 'Fasilitas atau tempat melakukan pemeriksaan cek gula darah terakhir.',
                    'min_age' => 15,
                    'updated_at' => $now,
                ]);

            // Q3 Aktivitas Fisik
            DB::table('mstr_questions')
                ->where('code', 'PHS-204')
                ->update([
                    'question_text' => 'Apakah anda melakukan aktivitas fisik (olahraga) minimal 150 menit per minggu secara terus menerus?',
                    'help_text' => 'Minimal 30 menit/hari atau akumulasi 150 menit/minggu secara teratur.',
                    'min_age' => 10,
                    'max_age' => null,
                    'updated_at' => $now,
                ]);

            // Q4 Cuci Tangan
            DB::table('mstr_questions')
                ->where('code', 'PHS-205')
                ->update([
                    'question_text' => 'Apakah anda melakukan cuci tangan dengan menggunakan sabun dan air mengalir atau dengan hand sanitizer saat : sebelum menyiapkan makanan/ sebelum dan setelah makan, setiap kali tangan kotor (memegang uang, binatang dan berkebun)/ setelah buang air besar/ setelah menceboki bayi atau anak/ setelah menggunakan pestisida atau insektisida/ sebelum menyusui bayi? (Ya, jika cuci tangan menggunakan sabun dan air mengalir atau hand sanitizer minimal di 3 waktu diatas)',
                    'help_text' => 'Pilih Ya jika mencuci tangan menggunakan sabun dan air mengalir atau hand sanitizer minimal di 3 waktu/kondisi di atas.',
                    'min_age' => 10,
                    'max_age' => null,
                    'updated_at' => $now,
                ]);

            // Q5 Konsumsi Buah & Sayur
            DB::table('mstr_questions')
                ->where('code', 'PHS-206')
                ->update([
                    'question_text' => 'Apakah anda mengonsumsi buah dan sayur minimal 3 porsi setiap hari? (dengan komposisi 3 porsi = 2 porsi sayur + 1 porsi buah)',
                    'help_text' => 'Komposisi standar: 3 porsi = 2 porsi sayur + 1 porsi buah setiap hari.',
                    'min_age' => 10,
                    'max_age' => null,
                    'updated_at' => $now,
                ]);

            // Q6 Merokok
            $q207 = DB::table('mstr_questions')->where('code', 'PHS-207')->first();
            DB::table('mstr_questions')
                ->where('code', 'PHS-207')
                ->update([
                    'question_text' => 'Apakah Saat Ini Anda Perokok Aktif?',
                    'help_text' => 'Perokok aktif adalah yang saat ini masih merokok rutin setiap hari atau berkala.',
                    'min_age' => 10,
                    'max_age' => null,
                    'updated_at' => $now,
                ]);

            DB::table('mstr_questions')
                ->where('code', 'PHS-208')
                ->update([
                    'parent_question_id' => $q207?->id,
                    'question_text' => 'Bila tidak, Apakah anda pernah merokok?',
                    'help_text' => 'Riwayat kebiasaan merokok di masa lalu bagi yang saat ini bukan perokok aktif.',
                    'min_age' => 10,
                    'max_age' => null,
                    'updated_at' => $now,
                ]);

            // Ensure standard label capitalization ('Ya' instead of 'YA')
            if ($q207) {
                DB::table('mstr_question_options')->where('question_id', $q207->id)->where('label', 'YA')->update(['label' => 'Ya']);
            }
            $q208 = DB::table('mstr_questions')->where('code', 'PHS-208')->first();
            if ($q208) {
                DB::table('mstr_question_options')->where('question_id', $q208->id)->where('label', 'YA')->update(['label' => 'Ya']);
            }

            // Deactivate non-standard question PHS-208-DUR
            DB::table('mstr_questions')
                ->where('code', 'PHS-208-DUR')
                ->update([
                    'is_active' => 0,
                    'updated_at' => $now,
                ]);

            // 2. Re-align options for PHS-206 (Buah dan Sayur):
            // < 3 porsi -> 0 (N), 3 porsi -> 1 (Y), > 3 porsi -> 1 (Y)
            $q206 = DB::table('mstr_questions')->where('code', 'PHS-206')->first();
            if ($q206) {
                DB::table('mstr_question_options')->where('question_id', $q206->id)->delete();
                DB::table('mstr_question_options')->insert([
                    [
                        'question_id' => $q206->id,
                        'label' => '< 3 porsi',
                        'value' => 'N',
                        'sort_order' => 1,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ],
                    [
                        'question_id' => $q206->id,
                        'label' => '3 porsi',
                        'value' => 'Y',
                        'sort_order' => 2,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ],
                    [
                        'question_id' => $q206->id,
                        'label' => '> 3 porsi',
                        'value' => 'Y',
                        'sort_order' => 3,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ],
                ]);
            }

            // 3. Update Indicator Rules (target_min_age = 10 for Aktivitas Fisik and Buah & Sayur)
            $q204 = DB::table('mstr_questions')->where('code', 'PHS-204')->first();
            if ($q204) {
                DB::table('mstr_indicator_rules')
                    ->where('question_id', $q204->id)
                    ->update([
                        'target_min_age' => 10,
                        'target_max_age' => null,
                        'updated_at' => $now,
                    ]);
            }

            if ($q206) {
                DB::table('mstr_indicator_rules')
                    ->where('question_id', $q206->id)
                    ->update([
                        'target_min_age' => 10,
                        'target_max_age' => null,
                        'passing_values' => json_encode(['Y']),
                        'updated_at' => $now,
                    ]);
            }

            // 4. Branching Dependency for PHS-208 ("Bila tidak, Apakah anda pernah merokok?")
            // PHS-208 should only be shown if PHS-207 == 'Y' (jawaban "Tidak" perokok aktif)
            $q207 = DB::table('mstr_questions')->where('code', 'PHS-207')->first();
            $q208 = DB::table('mstr_questions')->where('code', 'PHS-208')->first();
            $qDur = DB::table('mstr_questions')->where('code', 'PHS-208-DUR')->first();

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
                    // Update PHS-208 item attributes
                    DB::table('mstr_yearly_question_items')
                        ->where('id', $item208->id)
                        ->update([
                            'parent_item_id' => $item207->id,
                            'is_mandatory' => 0,
                            'updated_at' => $now,
                        ]);

                    // Remove existing dependency for item 208 if any
                    DB::table('mstr_question_dependencies')
                        ->where('question_item_id', $item208->id)
                        ->delete();

                    // Insert SHOW dependency when PHS-207 is 'Y'
                    DB::table('mstr_question_dependencies')->insert([
                        'question_item_id' => $item208->id,
                        'depends_on_item_id' => $item207->id,
                        'operator' => 'EQUALS',
                        'trigger_values' => json_encode(['Y']),
                        'action' => 'SHOW',
                        'logic_group' => 'AND',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }

                // Remove or deactivate PHS-208-DUR item from questionnaire
                if ($qDur) {
                    $itemDur = DB::table('mstr_yearly_question_items')
                        ->where('yearly_questionnaire_id', $questionnaire->id)
                        ->where('question_id', $qDur->id)
                        ->first();

                    if ($itemDur) {
                        DB::table('mstr_question_dependencies')
                            ->where('question_item_id', $itemDur->id)
                            ->delete();

                        $hasAnswers = DB::table('trx_survey_answers')
                            ->where('yearly_question_item_id', $itemDur->id)
                            ->exists();

                        if (!$hasAnswers) {
                            DB::table('mstr_yearly_question_items')
                                ->where('id', $itemDur->id)
                                ->delete();
                        }
                    }
                }
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Reversible if needed
    }
};
