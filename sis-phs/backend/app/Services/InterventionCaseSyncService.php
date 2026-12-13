<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\InterventionCase;
use App\Models\InterventionCaseEvent;
use App\Models\Survey;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class InterventionCaseSyncService
{
    /**
     * Synchronize intervention cases from a survey.
     *
     * @param string|Survey $surveyInput
     * @param int|null $actorUserId
     * @param string|null $context e.g. 'INITIAL', 'RESURVEY', 'REASSESSMENT', 'CORRECTION', 'VOID'
     * @return array Summary of sync actions
     */
    public static function syncFromSurvey(string|Survey $surveyInput, ?int $actorUserId = null, ?string $context = null): array
    {
        $service = new self();
        return $service->sync($surveyInput, $actorUserId, $context);
    }

    public function sync(string|Survey $surveyInput, ?int $actorUserId = null, ?string $context = null): array
    {
        $survey = ($surveyInput instanceof Survey)
            ? $surveyInput
            : Survey::with(['respondent.household.village', 'surveyor'])->find($surveyInput);

        if (!$survey) {
            return ['synced' => false, 'reason' => 'Survey not found'];
        }

        // If survey is VOID, handle reopening or re-syncing from previous latest survey
        if ($survey->status === 'VOID') {
            return $this->handleVoidSurvey($survey, $actorUserId);
        }

        // Check if survey summary is marked as is_latest = 1
        $summary = DB::table('summary_surveys')->where('survey_id', $survey->id)->first();
        if (!$summary || (int) $summary->is_latest !== 1) {
            // Not latest survey for respondent in this period, skip case generation
            return ['synced' => false, 'reason' => 'Survey is not latest'];
        }

        // Fetch indicator summaries for this survey
        $indicators = DB::table('summary_survey_indicators')
            ->where('survey_id', $survey->id)
            ->whereNotNull('indicator_id')
            ->get();

        if ($indicators->isEmpty()) {
            return ['synced' => false, 'reason' => 'No indicator summaries found'];
        }

        $kader = $survey->surveyor ?? User::find($survey->surveyor_user_id);
        $puskesmasId = $kader?->puskesmas_id;
        $villageId = $kader?->village_id ?? $survey->respondent?->household?->village_id;
        $districtId = $kader?->district_id ?? $survey->respondent?->household?->village?->district_id;
        $isCorrection = ($context === 'CORRECTION');

        $openedCount = 0;
        $resolvedCount = 0;
        $updatedCount = 0;

        DB::transaction(function () use (
            $survey,
            $indicators,
            $actorUserId,
            $kader,
            $puskesmasId,
            $villageId,
            $districtId,
            $isCorrection,
            $context,
            &$openedCount,
            &$resolvedCount,
            &$updatedCount
        ) {
            // Fetch all currently active cases for this respondent and period with lock
            $activeCases = InterventionCase::where('respondent_id', $survey->respondent_id)
                ->where('period_id', $survey->period_id)
                ->whereIn('status', ['OPEN', 'SCHEDULED', 'IN_PROGRESS', 'AWAITING_REASSESSMENT'])
                ->lockForUpdate()
                ->get()
                ->keyBy('indicator_id');

            foreach ($indicators as $ind) {
                $indicatorId = (int) $ind->indicator_id;
                $isApplicable = (int) $ind->is_applicable === 1;
                $isHealthy = (int) $ind->is_healthy === 1;

                $existingCase = $activeCases->get($indicatorId);

                if ($isApplicable && !$isHealthy) {
                    // Indikator gagal
                    if (!$existingCase) {
                        // Buka kasus baru
                        $openKey = "{$survey->respondent_id}-{$survey->period_id}-{$indicatorId}";
                        $newCase = InterventionCase::create([
                            'respondent_id' => $survey->respondent_id,
                            'household_id' => $survey->respondent?->household_id,
                            'period_id' => $survey->period_id,
                            'indicator_id' => $indicatorId,
                            'source_survey_id' => $survey->id,
                            'latest_survey_id' => $survey->id,
                            'assigned_kader_id' => $kader?->id,
                            'puskesmas_id' => $puskesmasId,
                            'village_id' => $villageId,
                            'district_id' => $districtId,
                            'status' => 'OPEN',
                            'opened_at' => now(),
                            'open_key' => $openKey,
                        ]);

                        $eventCode = $isCorrection ? 'OPENED_BY_CORRECTION' : 'OPENED';
                        InterventionCaseEvent::create([
                            'case_id' => $newCase->id,
                            'actor_user_id' => $actorUserId ?? $kader?->id,
                            'event' => $eventCode,
                            'from_status' => null,
                            'to_status' => 'OPEN',
                            'survey_id' => $survey->id,
                            'metadata' => [
                                'context' => $context,
                                'indicator_name' => $ind->indicator_name,
                            ],
                        ]);

                        $this->logActivity(
                            $actorUserId ?? $kader?->id,
                            'intervention-case.opened',
                            'intervention_case',
                            $newCase->id,
                            ['indicator_id' => $indicatorId, 'respondent_id' => $survey->respondent_id]
                        );

                        $openedCount++;
                    } else {
                        // Kasus sudah ada, update latest_survey_id
                        $fromStatus = $existingCase->status;
                        $toStatus = $fromStatus;
                        $eventCode = 'RESURVEY_SYNC';

                        if ($existingCase->status === 'AWAITING_REASSESSMENT') {
                            // Penilaian ulang masih gagal -> kembali ke IN_PROGRESS
                            $toStatus = 'IN_PROGRESS';
                            $eventCode = 'REASSESSED_UNHEALTHY';
                            $existingCase->status = 'IN_PROGRESS';
                        }

                        $existingCase->latest_survey_id = $survey->id;
                        $existingCase->save();

                        InterventionCaseEvent::create([
                            'case_id' => $existingCase->id,
                            'actor_user_id' => $actorUserId ?? $kader?->id,
                            'event' => $eventCode,
                            'from_status' => $fromStatus,
                            'to_status' => $toStatus,
                            'survey_id' => $survey->id,
                            'metadata' => [
                                'context' => $context,
                                'indicator_name' => $ind->indicator_name,
                            ],
                        ]);

                        $updatedCount++;
                    }
                } elseif ($isApplicable && $isHealthy) {
                    // Indikator sehat
                    if ($existingCase) {
                        $fromStatus = $existingCase->status;
                        $toStatus = $isCorrection ? 'CORRECTED' : 'RESOLVED';
                        $eventCode = $isCorrection ? 'CLOSED_BY_CORRECTION' : 'RESOLVED_BY_ASSESSMENT';

                        $existingCase->update([
                            'status' => $toStatus,
                            'resolved_by_survey_id' => $survey->id,
                            'latest_survey_id' => $survey->id,
                            'closed_at' => now(),
                            'closed_reason' => $isCorrection
                                ? 'Ditutup karena koreksi data survei oleh kader'
                                : 'Indikator dinilai sehat melalui evaluasi matrix',
                            'open_key' => null, // Free up the unique open_key
                        ]);

                        InterventionCaseEvent::create([
                            'case_id' => $existingCase->id,
                            'actor_user_id' => $actorUserId ?? $kader?->id,
                            'event' => $eventCode,
                            'from_status' => $fromStatus,
                            'to_status' => $toStatus,
                            'survey_id' => $survey->id,
                            'metadata' => [
                                'context' => $context,
                                'indicator_name' => $ind->indicator_name,
                            ],
                        ]);

                        $this->logActivity(
                            $actorUserId ?? $kader?->id,
                            'intervention-case.resolved',
                            'intervention_case',
                            $existingCase->id,
                            ['status' => $toStatus, 'survey_id' => $survey->id]
                        );

                        $resolvedCount++;
                    }
                } elseif (!$isApplicable) {
                    // Indikator tidak berlaku
                    if ($existingCase) {
                        $fromStatus = $existingCase->status;
                        $existingCase->update([
                            'status' => 'NOT_APPLICABLE',
                            'latest_survey_id' => $survey->id,
                            'closed_at' => now(),
                            'closed_reason' => 'Indikator tidak berlaku lagi untuk responden (usia/gender/kriteria)',
                            'open_key' => null,
                        ]);

                        InterventionCaseEvent::create([
                            'case_id' => $existingCase->id,
                            'actor_user_id' => $actorUserId ?? $kader?->id,
                            'event' => 'NOT_APPLICABLE',
                            'from_status' => $fromStatus,
                            'to_status' => 'NOT_APPLICABLE',
                            'survey_id' => $survey->id,
                            'metadata' => [
                                'context' => $context,
                                'indicator_name' => $ind->indicator_name,
                            ],
                        ]);

                        $updatedCount++;
                    }
                }
            }

            // Also update latest_survey_id on any other active cases of this respondent that were not part of this survey's indicators
            $processedIndicatorIds = $indicators->pluck('indicator_id')->all();
            foreach ($activeCases as $actCase) {
                if (!in_array($actCase->indicator_id, $processedIndicatorIds)) {
                    $actCase->latest_survey_id = $survey->id;
                    $actCase->save();
                }
            }
        });

        return [
            'synced' => true,
            'opened' => $openedCount,
            'resolved' => $resolvedCount,
            'updated' => $updatedCount,
        ];
    }

    /**
     * Handle cases when a survey is VOIDed by admin/puskesmas.
     */
    protected function handleVoidSurvey(Survey $voidedSurvey, ?int $actorUserId): array
    {
        // Find previous latest valid survey for this respondent and period
        $previousSurvey = Survey::where('respondent_id', $voidedSurvey->respondent_id)
            ->where('period_id', $voidedSurvey->period_id)
            ->whereNotIn('status', ['DRAFT', 'VOID'])
            ->where('id', '!=', $voidedSurvey->id)
            ->orderBy('submitted_at', 'desc')
            ->first();

        if ($previousSurvey) {
            // Re-evaluate scoring for previous survey so it becomes latest
            DynamicScoringEngineService::evaluateAndPersist($previousSurvey->id);
            return $this->sync($previousSurvey, $actorUserId, 'VOID_FALLBACK');
        } else {
            // No other valid survey exists for respondent in this period, cancel active cases
            InterventionCase::where('respondent_id', $voidedSurvey->respondent_id)
                ->where('period_id', $voidedSurvey->period_id)
                ->whereIn('status', ['OPEN', 'SCHEDULED', 'IN_PROGRESS', 'AWAITING_REASSESSMENT'])
                ->update([
                    'status' => 'CANCELLED',
                    'closed_at' => now(),
                    'closed_reason' => 'Survei dibatalkan (VOID): ' . ($voidedSurvey->void_reason ?? 'Tanpa alasan'),
                    'open_key' => null,
                ]);

            return ['synced' => true, 'action' => 'all_cases_cancelled'];
        }
    }

    protected function logActivity(?int $userId, string $action, string $entityType, $entityId, array $metadata = []): void
    {
        try {
            ActivityLog::create([
                'user_id' => $userId,
                'action' => $action,
                'entity_type' => $entityType,
                'entity_id' => (string) $entityId,
                'metadata' => $metadata,
                'ip_address' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('Failed to write activity log: ' . $e->getMessage());
        }
    }
}
