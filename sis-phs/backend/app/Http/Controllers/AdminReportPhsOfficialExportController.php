<?php

namespace App\Http\Controllers;

use App\Models\Indicator;
use App\Models\Period;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminReportPhsOfficialExportController extends Controller
{
    /**
     * Stream official 33-column respondent-level PHS Excel (.xls) report.
     */
    public function export(Request $request): StreamedResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $startDate = !empty($filters['startDate']) ? (string) $filters['startDate'] : null;
        $endDate = !empty($filters['endDate']) ? (string) $filters['endDate'] : null;
        $rawPeriodId = $filters['periodId'] ?? ($filters['period'] ?? null);
        $explicitPeriodId = (!empty($rawPeriodId) && is_numeric($rawPeriodId)) ? (int) $rawPeriodId : null;
        $explicitYear = !empty($filters['year']) ? (string) $filters['year'] : null;

        $districtId = !empty($filters['districtId']) ? (string) $filters['districtId'] : null;
        $villageId = !empty($filters['villageId']) ? (string) $filters['villageId'] : null;

        $roleCode = strtolower((string) ($user->role?->code ?? ''));
        $scopedPuskesmasId = ($roleCode === 'puskesmas' && $user->puskesmas_id) ? (int) $user->puskesmas_id : null;
        $puskesmasId = $scopedPuskesmasId ?: (!empty($filters['puskesmasId']) ? (int) $filters['puskesmasId'] : null);

        $healthStatus = !empty($filters['healthStatus']) ? strtoupper((string) $filters['healthStatus']) : null;
        $puskesmasValidationStatus = !empty($filters['puskesmasValidationStatus'])
            ? strtoupper((string) $filters['puskesmasValidationStatus'])
            : null;
        $dinkesValidationStatus = !empty($filters['dinkesValidationStatus'])
            ? strtoupper((string) $filters['dinkesValidationStatus'])
            : null;

        // Build base respondent-level query
        $baseQuery = DB::table('trx_surveys as s')
            ->leftJoin('summary_surveys as ss', 's.id', '=', 'ss.survey_id')
            ->join('mstr_respondents as r', 's.respondent_id', '=', 'r.id')
            ->leftJoin('mstr_households as h', 'r.household_id', '=', 'h.id')
            ->leftJoin('users as u', 's.surveyor_user_id', '=', 'u.id')
            ->leftJoin('reg_villages as v', DB::raw('COALESCE(ss.village_id, h.village_id)'), '=', 'v.id')
            ->leftJoin('reg_districts as d', DB::raw('COALESCE(ss.district_id, v.district_id)'), '=', 'd.id')
            ->leftJoin('mstr_faskes as f', DB::raw('COALESCE(ss.puskesmas_id, u.puskesmas_id)'), '=', 'f.id')
            ->whereNotIn('s.status', ['DRAFT', 'VOID'])
            ->where(function ($q) {
                $q->where('ss.is_latest', 1)
                  ->orWhereNull('ss.survey_id');
            });

        // Date / Period / Year filtering (mutually consistent)
        if ($explicitPeriodId) {
            $period = Period::find($explicitPeriodId);
            $baseQuery->where(function ($q) use ($explicitPeriodId, $period) {
                $q->where('s.period_id', $explicitPeriodId);
                if ($period && $period->year) {
                    $q->orWhere(function ($q2) use ($period) {
                        $q2->whereNull('s.period_id')
                           ->whereYear(DB::raw('COALESCE(s.submitted_at, s.created_at)'), $period->year);
                    });
                }
            });
        } elseif ($explicitYear) {
            $yearPeriodIds = DB::table('mstr_periods')->where('year', $explicitYear)->pluck('id')->all();
            $baseQuery->where(function ($q) use ($explicitYear, $yearPeriodIds) {
                $q->whereYear(DB::raw('COALESCE(s.submitted_at, s.created_at)'), $explicitYear);
                if (!empty($yearPeriodIds)) {
                    $q->orWhereIn('s.period_id', $yearPeriodIds);
                }
            });
        }

        if ($startDate && $endDate) {
            $baseQuery->whereBetween(DB::raw('DATE(COALESCE(s.submitted_at, s.created_at))'), [$startDate, $endDate]);
        } elseif ($startDate) {
            $baseQuery->where(DB::raw('DATE(COALESCE(s.submitted_at, s.created_at))'), '>=', $startDate);
        } elseif ($endDate) {
            $baseQuery->where(DB::raw('DATE(COALESCE(s.submitted_at, s.created_at))'), '<=', $endDate);
        }

        if ($districtId) {
            $baseQuery->where(DB::raw('COALESCE(ss.district_id, v.district_id)'), $districtId);
        }

        if ($puskesmasId) {
            $baseQuery->where(DB::raw('COALESCE(ss.puskesmas_id, u.puskesmas_id)'), $puskesmasId);
        }

        if ($villageId) {
            $baseQuery->where(DB::raw('COALESCE(ss.village_id, h.village_id)'), $villageId);
        }

        if ($healthStatus === 'SEHAT') {
            $baseQuery->where(function ($q) {
                $q->where('ss.is_healthy', 1)->orWhere('ss.is_phs_healthy', 1);
            });
        } elseif ($healthStatus === 'TIDAK_SEHAT') {
            $baseQuery->where('ss.total_applicable', '>', 0)
                      ->where('ss.is_healthy', 0)
                      ->where('ss.is_phs_healthy', 0);
        }

        if ($puskesmasValidationStatus && in_array($puskesmasValidationStatus, ['PENDING', 'VALID', 'INVALID'], true)) {
            $baseQuery->where('s.puskesmas_validation_status', $puskesmasValidationStatus);
        }

        if ($dinkesValidationStatus && in_array($dinkesValidationStatus, ['PENDING', 'VALID', 'INVALID'], true)) {
            $baseQuery->where('s.dinkes_validation_status', $dinkesValidationStatus);
        }

        // Preload indicator id -> code map
        $indicatorCodeById = Indicator::pluck('code', 'id')->all();

        $dateSuffix = ($startDate || $endDate)
            ? ($startDate ?: 'awal') . '-sd-' . ($endDate ?: 'akhir')
            : ($explicitYear ?: date('Y'));
        $filename = "format-resmi-phs-{$dateSuffix}.xls";

        $headers = [
            'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Pragma' => 'no-cache',
            'Cache-Control' => 'must-revalidate, post-check=0, pre-check=0',
            'Expires' => '0',
        ];

        return response()->stream(function () use ($baseQuery, $indicatorCodeById) {
            $out = fopen('php://output', 'w');

            fwrite($out, $this->buildWorkbookHeader());
            fwrite($out, $this->buildHeaderRow());

            $orderedQuery = (clone $baseQuery)
                ->select([
                    's.id as survey_id',
                    's.submitted_at',
                    's.created_at',
                    's.surveyor_role',
                    's.age_at_survey',
                    's.puskesmas_validation_status',
                    's.dinkes_validation_status',
                    'd.name as district_name',
                    'v.name as village_name',
                    'f.name as puskesmas_name',
                    'h.rw',
                    'h.rt',
                    'h.no_kk',
                    'r.nik',
                    'r.name as respondent_name',
                    'r.gender',
                    'r.education',
                    'r.occupation',
                    'ss.is_healthy',
                    'ss.is_phs_healthy',
                    'ss.total_applicable',
                ])
                ->orderByDesc(DB::raw('COALESCE(s.submitted_at, s.created_at)'))
                ->orderBy('s.id');

            $chunkSize = 500;
            $offset = 0;

            while (true) {
                $rows = (clone $orderedQuery)->offset($offset)->limit($chunkSize)->get();
                if ($rows->isEmpty()) {
                    break;
                }

                $surveyIds = $rows->pluck('survey_id')->all();

                // Batch-load answers for this chunk
                $rawAnswers = DB::table('trx_survey_answers as a')
                    ->join('mstr_yearly_question_items as yqi', 'a.yearly_question_item_id', '=', 'yqi.id')
                    ->join('mstr_questions as q', 'yqi.question_id', '=', 'q.id')
                    ->leftJoin('mstr_question_options as o', 'a.answer_option_id', '=', 'o.id')
                    ->whereIn('a.survey_id', $surveyIds)
                    ->select([
                        'a.survey_id',
                        'q.code as question_code',
                        'o.label as option_label',
                        'o.value as option_value',
                        'a.answer_text',
                    ])
                    ->get();

                $answersBySurvey = [];
                foreach ($rawAnswers as $ans) {
                    $label = $this->resolveAnswerLabel($ans->question_code, $ans->option_label, $ans->answer_text);
                    $answersBySurvey[$ans->survey_id][strtoupper((string) $ans->question_code)] = $label;
                }

                // Batch-load indicator evaluations for this chunk
                $rawIndicators = DB::table('summary_survey_indicators')
                    ->whereIn('survey_id', $surveyIds)
                    ->select(['survey_id', 'indicator_id', 'indicator_name', 'is_applicable', 'is_healthy'])
                    ->get();

                $indicatorsBySurvey = [];
                foreach ($rawIndicators as $ind) {
                    $code = $indicatorCodeById[$ind->indicator_id] ?? $this->inferIndicatorCode($ind->indicator_name);
                    if ($code) {
                        $indicatorsBySurvey[$ind->survey_id][$code] = [
                            'is_applicable' => (bool) $ind->is_applicable,
                            'is_healthy' => (bool) $ind->is_healthy,
                        ];
                    }
                }

                foreach ($rows as $row) {
                    $ansMap = $answersBySurvey[$row->survey_id] ?? [];
                    $indMap = $indicatorsBySurvey[$row->survey_id] ?? [];

                    $timestamp = $row->submitted_at ?: $row->created_at;
                    $timestampStr = $timestamp ? Carbon::parse($timestamp)->format('Y-m-d H:i:s') : '-';

                    $noKk = trim((string) ($row->no_kk ?? ''));
                    $nik = trim((string) ($row->nik ?? ''));
                    if ($noKk !== '' && $nik !== '') {
                        $kkNik = "{$noKk} / {$nik}";
                    } elseif ($noKk !== '') {
                        $kkNik = "{$noKk} / -";
                    } elseif ($nik !== '') {
                        $kkNik = "- / {$nik}";
                    } else {
                        $kkNik = '-';
                    }

                    $age = $row->age_at_survey !== null ? (int) $row->age_at_survey : null;
                    $ageBracket = $this->resolveAgeBracket($age);

                    $gender = match (strtoupper(trim((string) ($row->gender ?? '')))) {
                        'L' => 'Laki-laki',
                        'P' => 'Perempuan',
                        default => '-',
                    };

                    $education = trim((string) ($row->education ?? '')) !== '' ? trim((string) $row->education) : '-';
                    $occupation = trim((string) ($row->occupation ?? '')) !== '' ? trim((string) $row->occupation) : '-';

                    $cekTensi = $ansMap['PHS-201'] ?? ($ansMap['PHS-105'] ?? '-');
                    $nilaiTensi = $this->formatIndicatorScore($indMap['IND_TEKANAN_DARAH'] ?? null);
                    $locTensi = $ansMap['PHS-201-LOC'] ?? '-';

                    $cekGula = $ansMap['PHS-202'] ?? ($ansMap['PHS-106'] ?? '-');
                    $nilaiGula = $this->formatIndicatorScore($indMap['IND_GULA_DARAH'] ?? null);
                    $locGula = $ansMap['PHS-203'] ?? '-';

                    $aktivitas = $ansMap['PHS-204'] ?? ($ansMap['PHS-101'] ?? '-');
                    $nilaiAktivitas = $this->formatIndicatorScore($indMap['IND_AKTIVITAS_FISIK'] ?? null);

                    $cuciTangan = $ansMap['PHS-205'] ?? ($ansMap['PHS-102'] ?? '-');
                    $nilaiCuciTangan = $this->formatIndicatorScore($indMap['IND_CUCI_TANGAN'] ?? null);

                    $buahSayur = $ansMap['PHS-206'] ?? ($ansMap['PHS-103'] ?? '-');
                    $nilaiBuahSayur = $this->formatIndicatorScore($indMap['IND_BUAH_SAYUR'] ?? null);

                    $perokokAktif = $ansMap['PHS-207'] ?? ($ansMap['PHS-104'] ?? '-');
                    $pernahMerokok = $ansMap['PHS-208'] ?? '-';
                    $lamaBerhenti = $ansMap['PHS-208-DUR'] ?? '-';
                    $nilaiMerokok = $this->formatIndicatorScore($indMap['IND_MEROKOK'] ?? null);

                    $totalApplicable = (int) ($row->total_applicable ?? 0);
                    if ($totalApplicable > 0) {
                        $isHealthy = ((int) ($row->is_healthy ?? 0) === 1) || ((int) ($row->is_phs_healthy ?? 0) === 1);
                        $kesimpulan = $isHealthy ? 'Perilaku Hidup Sehat' : 'Perilaku Hidup Tidak Sehat';
                    } else {
                        $kesimpulan = '-';
                    }

                    $cells = [
                        ['v' => $timestampStr, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $this->valOrDash($row->district_name), 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $this->valOrDash($row->village_name), 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $this->valOrDash($row->puskesmas_name), 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $this->formatSurveyorRole($row->surveyor_role), 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $this->valOrDash($row->rw), 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $this->valOrDash($row->rt), 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $kkNik, 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $this->valOrDash($row->respondent_name), 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $gender, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $ageBracket, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $age !== null ? $age : '-', 't' => $age !== null ? 'Number' : 'String', 's' => 'DataCenter'],
                        ['v' => $education, 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $occupation, 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $cekTensi, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $nilaiTensi, 't' => is_int($nilaiTensi) ? 'Number' : 'String', 's' => 'DataCenter'],
                        ['v' => $locTensi, 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $cekGula, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $nilaiGula, 't' => is_int($nilaiGula) ? 'Number' : 'String', 's' => 'DataCenter'],
                        ['v' => $locGula, 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $aktivitas, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $nilaiAktivitas, 't' => is_int($nilaiAktivitas) ? 'Number' : 'String', 's' => 'DataCenter'],
                        ['v' => $cuciTangan, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $nilaiCuciTangan, 't' => is_int($nilaiCuciTangan) ? 'Number' : 'String', 's' => 'DataCenter'],
                        ['v' => $buahSayur, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $nilaiBuahSayur, 't' => is_int($nilaiBuahSayur) ? 'Number' : 'String', 's' => 'DataCenter'],
                        ['v' => $perokokAktif, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $pernahMerokok, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $lamaBerhenti, 't' => 'String', 's' => 'DataLeft'],
                        ['v' => $nilaiMerokok, 't' => is_int($nilaiMerokok) ? 'Number' : 'String', 's' => 'DataCenter'],
                        ['v' => $kesimpulan, 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $this->formatValidationStatus($row->puskesmas_validation_status), 't' => 'String', 's' => 'DataCenter'],
                        ['v' => $this->formatValidationStatus($row->dinkes_validation_status), 't' => 'String', 's' => 'DataCenter'],
                    ];

                    fwrite($out, $this->renderRow($cells));
                }

                if ($rows->count() < $chunkSize) {
                    break;
                }

                $offset += $chunkSize;
            }

            fwrite($out, "</Table></Worksheet></Workbook>");
            fclose($out);
        }, 200, $headers);
    }

    private function valOrDash(mixed $value): string
    {
        $str = trim((string) ($value ?? ''));
        return $str !== '' ? $str : '-';
    }

    private function formatSurveyorRole(?string $role): string
    {
        return match (strtoupper(trim((string) $role))) {
            'KADER' => 'Kader',
            'NAKES', 'TENAGA_KESEHATAN', 'PUSKESMAS' => 'Tenaga Kesehatan',
            'ADMIN' => 'Admin',
            'DINKES' => 'Dinas Kesehatan',
            'MANDIRI', 'RESPONDEN' => 'Responden/Mandiri',
            default => $this->valOrDash($role),
        };
    }

    private function resolveAgeBracket(?int $age): string
    {
        if ($age === null) {
            return '-';
        }
        if ($age < 10) {
            return '< 10 Tahun';
        }
        if ($age <= 14) {
            return '10 - 14 Tahun';
        }
        if ($age <= 19) {
            return '15 - 19 Tahun';
        }
        if ($age <= 44) {
            return '20 - 44 Tahun';
        }
        if ($age <= 59) {
            return '45 - 59 Tahun';
        }
        return '≥ 60 Tahun';
    }

    private function formatIndicatorScore(?array $eval): int|string
    {
        if (!$eval || !$eval['is_applicable']) {
            return '-';
        }
        return $eval['is_healthy'] ? 1 : 0;
    }

    private function formatValidationStatus(?string $status): string
    {
        return match (strtoupper(trim((string) $status))) {
            'VALID' => 'Valid',
            'INVALID' => 'Tidak Valid',
            default => 'Belum Divalidasi',
        };
    }

    private function resolveAnswerLabel(?string $code, ?string $optionLabel, ?string $answerText): string
    {
        $label = trim((string) ($optionLabel ?? ''));
        if ($label !== '') {
            return $label;
        }

        $raw = trim((string) ($answerText ?? ''));
        if ($raw === '') {
            return '-';
        }

        $upperCode = strtoupper((string) $code);
        $upperRaw = strtoupper($raw);

        // PHS-207 is inverted: 'N' = Ya (Perokok Aktif), 'Y' = Tidak (Bukan Perokok Aktif)
        if ($upperCode === 'PHS-207') {
            if ($upperRaw === 'N') {
                return 'Ya';
            }
            if ($upperRaw === 'Y') {
                return 'Tidak';
            }
        }

        if ($upperRaw === 'Y') {
            return 'Ya';
        }
        if ($upperRaw === 'N') {
            return 'Tidak';
        }

        return $raw;
    }

    private function inferIndicatorCode(?string $name): ?string
    {
        $lower = strtolower((string) $name);
        if (str_contains($lower, 'tekanan darah')) {
            return 'IND_TEKANAN_DARAH';
        }
        if (str_contains($lower, 'gula darah')) {
            return 'IND_GULA_DARAH';
        }
        if (str_contains($lower, 'aktivitas fisik') || str_contains($lower, 'aktifitas fisik')) {
            return 'IND_AKTIVITAS_FISIK';
        }
        if (str_contains($lower, 'cuci tangan')) {
            return 'IND_CUCI_TANGAN';
        }
        if (str_contains($lower, 'buah') || str_contains($lower, 'sayur')) {
            return 'IND_BUAH_SAYUR';
        }
        if (str_contains($lower, 'merokok') || str_contains($lower, 'rokok')) {
            return 'IND_MEROKOK';
        }
        return null;
    }

    private function escapeXml(mixed $value): string
    {
        return htmlspecialchars((string) ($value ?? ''), ENT_XML1 | ENT_COMPAT, 'UTF-8');
    }

    private function renderRow(array $cells): string
    {
        $xml = '<Row>';
        foreach ($cells as $cell) {
            $type = $cell['t'];
            $style = $cell['s'];
            $val = $this->escapeXml($cell['v']);
            $xml .= "<Cell ss:StyleID=\"{$style}\"><Data ss:Type=\"{$type}\">{$val}</Data></Cell>";
        }
        $xml .= "</Row>\n";
        return $xml;
    }

    private function buildWorkbookHeader(): string
    {
        $widths = [
            125, // 1. Timestamp
            120, // 2. Kecamatan
            135, // 3. Desa/ Kelurahan
            145, // 4. Puskesmas
            130, // 5. Siapa yang melakukan pendataan
            55,  // 6. RW
            55,  // 7. RT
            210, // 8. Nomor Kartu Keluarga/ NIK
            160, // 9. Nama Responden
            95,  // 10. Jenis Kelamin
            105, // 11. Rentang Usia
            55,  // 12. Usia
            125, // 13. Pendidikan Terakhir
            125, // 14. Pekerjaan
            140, // 15. Cek Tekanan Darah
            105, // 16. Penilaian Cek Tekanan Darah
            145, // 17. Lokasi Cek Tekanan Darah
            140, // 18. Cek Gula Darah
            105, // 19. Penilaian Cek Gula Darah
            145, // 20. Lokasi Cek Gula Darah
            150, // 21. Aktivitas Fisik
            105, // 22. Penilaian Aktivitas Fisik
            200, // 23. Cuci Tangan
            105, // 24. Penilaian Cuci Tangan
            150, // 25. Buah dan Sayur
            105, // 26. Penilaian Buah dan Sayur
            115, // 27. Perokok Aktif
            115, // 28. Pernah Merokok
            135, // 29. Lama Berhenti Merokok
            105, // 30. Penilaian Tidak Merokok
            155, // 31. Kesimpulan
            125, // 32. Validasi Puskesmas
            135, // 33. Validasi Kabupaten/Kota
        ];

        $colXml = '';
        foreach ($widths as $w) {
            $colXml .= "<Column ss:Width=\"{$w}\"/>\n";
        }

        return <<<XML
<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook
  xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/>
    </Style>
    <Style ss:ID="HeaderPurple">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#5B3E8C" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="DataCenter">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/>
    </Style>
    <Style ss:ID="DataLeft">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Format Resmi PHS">
    <Table>
{$colXml}
XML;
    }

    private function buildHeaderRow(): string
    {
        $headers = [
            'Timestamp',
            'Kecamatan',
            'Desa/ Kelurahan',
            'Puskesmas',
            'Siapa yang melakukan pendataan',
            'RW',
            'RT',
            'Nomor Kartu Keluarga/ NIK',
            'Nama Responden',
            'Jenis Kelamin',
            'Rentang Usia',
            'Usia',
            'Pendidikan Terakhir',
            'Pekerjaan',
            'Apakah anda melakukan cek tekanan darah minimal 1 kali dalam 1 tahun?',
            'Penilaian Indikator Cek Tekanan Darah',
            'Jika Ya, dimana anda melakukan Cek Tekanan Darah?',
            'Apakah anda melakukan cek gula darah minimal 1 kali dalam 1 tahun?',
            'Penilaian Indikator Cek Gula Darah',
            'Jika Ya, dimana anda melakukan Cek gula darah?',
            'Apakah anda melakukan aktivitas fisik (olahraga) minimal 150 menit per minggu secara terus menerus?',
            'Penilaian Indikator Aktivitas Fisik',
            'Apakah anda melakukan cuci tangan dengan menggunakan sabun dan air mengalir atau dengan hand sanitizer saat sebelum menyiapkan makanan/ sebelum dan setelah makan, setiap kali tangan kotor (memegang uang, binatang dan berkebun)/ setelah buang air besar/ setelah menceboki bayi atau anak/ setelah menggunakan pestisida atau insektisida/ sebelum menyusui bayi?',
            'Penilaian Indikator Cuci Tangan Pakai Sabun',
            'Apakah anda mengonsumsi buah dan sayur minimal 3 porsi setiap hari?',
            'Penilaian Indikator Makan Sayur dan Buah',
            'Apakah Saat Ini Anda Perokok Aktif?',
            'Apakah anda pernah merokok?',
            'Sudah berapa lama anda berhenti merokok?',
            'Penilaian Indikator Tidak Merokok',
            'Kesimpulan',
            'Validasi Puskesmas',
            'Validasi Kabupaten/Kota',
        ];

        $xml = '<Row ss:Height="68">';
        foreach ($headers as $title) {
            $xml .= '<Cell ss:StyleID="HeaderPurple"><Data ss:Type="String">' . $this->escapeXml($title) . '</Data></Cell>';
        }
        $xml .= "</Row>\n";
        return $xml;
    }
}
