<?php

namespace App\Services;

class SurveySummaryService
{
    /**
     * Generate or update summary for a given survey_id using DynamicScoringEngineService.
     */
    public static function generateSummaryForSurvey($surveyId)
    {
        return DynamicScoringEngineService::evaluateAndPersist($surveyId);
    }
}
