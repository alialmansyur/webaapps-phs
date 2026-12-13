<?php

namespace App\Http\Controllers;

use App\Models\Faskes;
use App\Models\Household;
use App\Models\Period;
use App\Models\Respondent;
use App\Models\Survey;
use App\Models\SurveyAnswer;
use App\Models\Village;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use App\Services\DynamicScoringEngineService;
use App\Services\InterventionCaseSyncService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SurveyImportController extends Controller
{
    /**
     * Download CSV template for survey import, complete with active questionnaire questions.
     */
    public function template(Request $request): StreamedResponse|JsonResponse
    {
        $user = $request->user();

        $activePeriod = Period::where('is_active', true)->orderByDesc('year')->orderByDesc('id')->first();
        if (!$activePeriod) {
            $questionnaire = YearlyQuestionnaire::with('items.question.options')->latest()->first();
        } else {
            $questionnaire = YearlyQuestionnaire::with('items.question.options')->where('period_id', $activePeriod->id)->first();
        }

        if (!$questionnaire) {
            return response()->json(['message' => 'Belum ada kuesioner aktif'], 404);
        }

        $items = YearlyQuestionItem::with(['question.options'])
            ->where('yearly_questionnaire_id', $questionnaire->id)
            ->whereHas('question', fn($q) => $q->where('is_active', true))
            ->orderBy('sort_order')
            ->get();

        // Retrieve valid villages for this user/puskesmas
        $villagesQuery = Village::query()->orderBy('name');
        if ($user && $user->puskesmas_id) {
            $villagesQuery->whereHas('faskes', fn($q) => $q->where('mstr_faskes.id', $user->puskesmas_id));
        }
        $villages = $villagesQuery->limit(20)->get();

        $fileName = 'Template_Import_Survei_PHS_' . ($activePeriod ? $activePeriod->year : date('Y')) . '.csv';

        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$fileName}\"",
            'Pragma' => 'no-cache',
            'Cache-Control' => 'must-revalidate, post-check=0, pre-check=0',
            'Expires' => '0',
        ];

        return response()->stream(function () use ($items, $villages) {
            $output = fopen('php://output', 'w');
            // Write UTF-8 BOM so Excel opens it with proper character encoding
            fprintf($output, chr(0xEF) . chr(0xBB) . chr(0xBF));

            // Standard identity columns
            $cols = [
                'no_kk',
                'nik',
                'nama',
                'umur',
                'gender',
                'pendidikan',
                'pekerjaan',
                'desa_id',
                'rt',
                'rw',
                'alamat',
            ];

            // Question columns based on question code (e.g. PHS-101, PHS-102)
            foreach ($items as $item) {
                if ($item->question) {
                    $cols[] = $item->question->code;
                }
            }

            fputcsv($output, $cols, ';');

            // Example Row 1
            $sampleVillageId = $villages->first()?->id ?? '3201010001';
            $sampleRow = [
                '3201012345670001',
                '3201010101900001',
                'Budi Santoso',
                '35',
                'L',
                'SMA',
                'Wiraswasta',
                $sampleVillageId,
                '001',
                '002',
                'Jl. Melati No. 10 RT 001 RW 002',
            ];

            foreach ($items as $item) {
                $options = $item->question?->options;
                $defaultOpt = $options && $options->count() > 0 ? $options->first()->value : 'Y';
                $sampleRow[] = $defaultOpt;
            }

            fputcsv($output, $sampleRow, ';');

            // Instruction Comment Rows at the bottom
            fputcsv($output, [], ';');
            fputcsv($output, ['# PANDUAN PENGISIAN:'], ';');
            fputcsv($output, ['# 1. Kolom no_kk dan nik harus 16 digit angka.'], ';');
            fputcsv($output, ['# 2. Umur minimal 10 tahun.'], ';');
            fputcsv($output, ['# 3. Gender diisi L atau P.'], ';');
            fputcsv($output, ['# 4. Nilai kolom pertanyaan (misal PHS-101) diisi kode opsi: Y (Ya) / T atau N (Tidak), atau angka nilai jika pertanyaan numerik.'], ';');
            fputcsv($output, ['# 5. Referensi ID Desa yang tersedia:'], ';');
            foreach ($villages as $v) {
                fputcsv($output, ["# {$v->id} - {$v->name}"], ';');
            }

            fclose($output);
        }, 200, $headers);
    }

    /**
     * Import survey batch from uploaded CSV or JSON file.
     */
    public function import(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required_without:rows|file|max:10240', // Max 10MB
            'rows' => 'nullable|array',
            'village_id' => 'nullable|string',
        ]);

        $user = $request->user();

        $activePeriod = Period::where('is_active', true)->orderByDesc('year')->orderByDesc('id')->first();
        if (!$activePeriod) {
            return response()->json(['message' => 'Tidak ada periode aktif untuk menyimpan survei'], 400);
        }

        $questionnaire = YearlyQuestionnaire::with(['items.question.options'])
            ->where('period_id', $activePeriod->id)
            ->first();

        if (!$questionnaire) {
            $questionnaire = YearlyQuestionnaire::with(['items.question.options'])->latest()->first();
        }

        if (!$questionnaire) {
            return response()->json(['message' => 'Kuesioner aktif tidak ditemukan.'], 400);
        }

        $items = YearlyQuestionItem::with(['question.options'])
            ->where('yearly_questionnaire_id', $questionnaire->id)
            ->get();

        $questionMap = [];
        foreach ($items as $item) {
            if ($item->question) {
                $code = strtoupper(trim($item->question->code));
                $questionMap[$code] = $item;
            }
        }

        // Parse input rows
        $rawRows = [];
        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $ext = strtolower($file->getClientOriginalExtension());
            $content = file_get_contents($file->getRealPath());

            if ($ext === 'json') {
                $rawRows = json_decode($content, true) ?: [];
            } else {
                // Parse CSV with auto-detection for semicolon or comma
                $lines = explode("\n", str_replace(["\r\n", "\r"], "\n", $content));
                $header = null;
                $delimiter = str_contains($lines[0] ?? '', ';') ? ';' : ',';

                foreach ($lines as $lineStr) {
                    $trimmed = trim($lineStr);
                    if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                        continue;
                    }

                    $parsed = str_getcsv($lineStr, $delimiter);
                    if (!$header) {
                        // Strip UTF-8 BOM if present
                        $parsed[0] = preg_replace('/^\xEF\xBB\xBF/', '', $parsed[0] ?? '');
                        $header = array_map(fn($h) => strtolower(trim($h)), $parsed);
                        continue;
                    }

                    if (count($parsed) >= count($header)) {
                        $combined = [];
                        foreach ($header as $idx => $key) {
                            $combined[$key] = trim($parsed[$idx] ?? '');
                        }
                        $rawRows[] = $combined;
                    }
                }
            }
        } elseif (is_array($request->input('rows'))) {
            $rawRows = $request->input('rows');
        }

        if (empty($rawRows)) {
            return response()->json(['message' => 'Data impor kosong atau format berkas tidak dikenali.'], 422);
        }

        $defaultVillageId = $request->input('village_id') ?: $user->village_id;
        if (!$defaultVillageId && $user->puskesmas_id) {
            $pkmVillage = DB::table('mstr_faskes_villages')->where('faskes_id', $user->puskesmas_id)->first();
            $defaultVillageId = $pkmVillage?->village_id;
        }
        if (!$defaultVillageId) {
            $firstVillage = DB::table('reg_villages')->first();
            $defaultVillageId = $firstVillage?->id;
        }

        $surveyorRole = $user->hasRole('puskesmas') ? 'TENAGA_KESEHATAN' : ($user->hasRole('nakes') ? 'TENAGA_KESEHATAN' : 'KADER');

        $successCount = 0;
        $errorList = [];

        foreach ($rawRows as $index => $row) {
            $rowNum = $index + 2; // Excel row numbering (1 header + 1-based index)

            $nik = trim($row['nik'] ?? '');
            $noKk = trim($row['no_kk'] ?? $row['nokk'] ?? '');
            $nama = trim($row['nama'] ?? $row['name'] ?? '');
            $umur = isset($row['umur']) ? (int) $row['umur'] : (int) ($row['age'] ?? 0);
            $gender = strtoupper(trim($row['gender'] ?? $row['jenis_kelamin'] ?? 'L'));
            $rt = trim($row['rt'] ?? '001');
            $rw = trim($row['rw'] ?? '001');
            $alamat = trim($row['alamat'] ?? $row['address'] ?? 'Alamat domisili');
            $education = trim($row['pendidikan'] ?? $row['education'] ?? 'SMA');
            $occupation = trim($row['pekerjaan'] ?? $row['occupation'] ?? 'Wiraswasta');
            $villageId = trim($row['desa_id'] ?? $row['village_id'] ?? '') ?: $defaultVillageId;

            // Basic row validation
            if (!$nik || strlen($nik) < 10) {
                $errorList[] = ["baris" => $rowNum, "pesan" => "NIK wajib diisi (minimal 10 digit)."];
                continue;
            }

            if (!$nama) {
                $errorList[] = ["baris" => $rowNum, "pesan" => "Nama responden tidak boleh kosong."];
                continue;
            }

            if ($umur < 10) {
                $errorList[] = ["baris" => $rowNum, "pesan" => "Usia responden ({$umur} thn) kurang dari 10 tahun."];
                continue;
            }

            // Check if village exists
            if (!DB::table('reg_villages')->where('id', $villageId)->exists()) {
                $errorList[] = ["baris" => $rowNum, "pesan" => "ID Desa '{$villageId}' tidak ditemukan di master wilayah."];
                continue;
            }

            // Check duplicate NIK in active period
            $existingRespondent = Respondent::where('nik', $nik)->first();
            if ($existingRespondent) {
                $hasSurvey = Survey::where('respondent_id', $existingRespondent->id)
                    ->where('period_id', $activePeriod->id)
                    ->whereNotIn('status', ['DRAFT', 'VOID'])
                    ->exists();

                if ($hasSurvey) {
                    $errorList[] = ["baris" => $rowNum, "pesan" => "Responden dengan NIK {$nik} sudah memiliki survei pada periode ini."];
                    continue;
                }
            }

            // Perform DB transaction for this row
            DB::beginTransaction();
            try {
                $household = Household::updateOrCreate(
                    ['no_kk' => $noKk ?: $nik],
                    [
                        'head_of_family_name' => $nama,
                        'village_id' => $villageId,
                        'rw' => $rw,
                        'rt' => $rt,
                        'address' => $alamat,
                    ]
                );

                $respondent = Respondent::updateOrCreate(
                    ['nik' => $nik],
                    [
                        'household_id' => $household->id,
                        'name' => $nama,
                        'gender' => in_array($gender, ['L', 'P'], true) ? $gender : 'L',
                        'education' => $education,
                        'occupation' => $occupation,
                    ]
                );

                $survey = Survey::create([
                    'id' => Str::uuid(),
                    'yearly_questionnaire_id' => $questionnaire->id,
                    'period_id' => $activePeriod->id,
                    'surveyor_user_id' => $user->id,
                    'surveyor_role' => $surveyorRole,
                    'respondent_id' => $respondent->id,
                    'age_at_survey' => $umur,
                    'status' => 'SUBMITTED',
                    'survey_type' => 'INITIAL',
                    'submitted_at' => now(),
                ]);

                // Map answers from row columns
                foreach ($questionMap as $qCode => $item) {
                    $lookupKeys = [
                        strtolower($qCode),
                        strtoupper($qCode),
                        str_replace('-', '_', strtolower($qCode)),
                        str_replace('-', '', strtolower($qCode)),
                    ];

                    $val = null;
                    foreach ($lookupKeys as $lk) {
                        if (isset($row[$lk]) && $row[$lk] !== '') {
                            $val = trim($row[$lk]);
                            break;
                        }
                    }

                    if ($val === null) {
                        // Fallback default answer if omitted
                        $firstOpt = $item->question?->options?->first();
                        $val = $firstOpt ? $firstOpt->value : 'Y';
                    }

                    // Resolve option ID if available
                    $matchedOption = null;
                    if ($item->question && $item->question->options) {
                        $matchedOption = $item->question->options->first(function ($opt) use ($val) {
                            return strcasecmp($opt->value, $val) === 0 || strcasecmp($opt->label, $val) === 0;
                        });
                    }

                    SurveyAnswer::create([
                        'survey_id' => $survey->id,
                        'yearly_question_item_id' => $item->id,
                        'answer_text' => $matchedOption ? $matchedOption->value : $val,
                        'answer_option_id' => $matchedOption?->id,
                    ]);
                }

                // Dynamic scoring & sync cases
                DynamicScoringEngineService::evaluateAndPersist($survey->id);
                InterventionCaseSyncService::syncFromSurvey($survey->id, $user->id, 'INITIAL');

                DB::commit();
                $successCount++;
            } catch (\Throwable $e) {
                DB::rollBack();
                $errorList[] = ["baris" => $rowNum, "pesan" => "Gagal menyimpan survei: " . $e->getMessage()];
            }
        }

        return response()->json([
            'message' => "Proses impor selesai. Berhasil: {$successCount}, Gagal: " . count($errorList),
            'total_rows' => count($rawRows),
            'success_count' => $successCount,
            'failed_count' => count($errorList),
            'errors' => $errorList,
        ]);
    }
}
