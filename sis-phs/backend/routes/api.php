<?php

use App\Http\Controllers\AdminIndicatorController;
use App\Http\Controllers\AdminInterventionController;
use App\Http\Controllers\AdminQuestionDependencyController;
use App\Http\Controllers\AdminReportIksController;
use App\Http\Controllers\AdminReportPhsKabupatenController;
use App\Http\Controllers\AdminReportPhsOfficialExportController;
use App\Http\Controllers\AdminReportRankingsController;
use App\Http\Controllers\AdminReportSurveyIndicatorsController;
use App\Http\Controllers\AdminReportSurveyProgressController;
use App\Http\Controllers\AdminScoringConfigController;
use App\Http\Controllers\AdminSurveyBuilderController;
use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\Api\InterventionCaseController;
use App\Http\Controllers\Api\InterventionController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\FaskesController;
use App\Http\Controllers\InterventionMonitoringController;
use App\Http\Controllers\Kader\ProfileController;
use App\Http\Controllers\Kader\SurveyController;
use App\Http\Controllers\Kader\WilayahController;
use App\Http\Controllers\KaderUserController;
use App\Http\Controllers\LookupController;
use App\Http\Controllers\PeriodController;
use App\Http\Controllers\Puskesmas\SurveyVerificationController;
use App\Http\Controllers\PuskesmasReportDesaController;
use App\Http\Controllers\SurveyDatabaseController;
use App\Http\Controllers\SurveyImportController;
use App\Http\Controllers\QuestionController;
use App\Http\Controllers\RbacController;
use App\Http\Controllers\RegionController;
use Illuminate\Support\Facades\Route;

// Public & authentication routes
Route::prefix('auth')->group(function (): void {
    Route::middleware('throttle:login')->group(function (): void {
        Route::post('login', [AuthController::class, 'login']);
        Route::post('forgot-password', [AuthController::class, 'forgotPassword']);
        Route::post('reset-password', [AuthController::class, 'resetPassword']);
    });

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);
    });
});

// Authenticated application routes
Route::middleware('auth:sanctum')->group(function (): void {

    // Common lookups accessible by all authenticated roles
    Route::prefix('lookups')->group(function (): void {
        Route::get('roles', [LookupController::class, 'roles']);
        Route::get('districts', [LookupController::class, 'districts']);
        Route::get('puskesmas', [LookupController::class, 'puskesmas']);
        Route::get('faskes', [LookupController::class, 'faskes']);
        Route::get('villages', [LookupController::class, 'villages']);
    });

    // Own account profile: every authenticated role manages only its own account
    Route::prefix('kader/profile')->group(function (): void {
        Route::get('', [ProfileController::class, 'index']);
        Route::put('', [ProfileController::class, 'update']);
        Route::put('password', [ProfileController::class, 'updatePassword']);
    });

    // Periods are readable by admin, dinkes and puskesmas; writes stay admin-only
    Route::middleware('role:admin,dinkes,puskesmas')->prefix('admin/settings/periods')->group(function (): void {
        Route::get('', [PeriodController::class, 'index']);
        Route::get('{period}', [PeriodController::class, 'show']);
    });

    // Kader accounts: admin (all) and puskesmas (only kaders of its own faskes, enforced in controller)
    Route::middleware('role:admin,puskesmas')->prefix('admin/users/kader')->group(function (): void {
        Route::get('', [KaderUserController::class, 'index']);
        Route::post('', [KaderUserController::class, 'store']);
        Route::get('{id}', [KaderUserController::class, 'show']);
        Route::put('{id}', [KaderUserController::class, 'update']);
        Route::post('{id}/reset-password', [KaderUserController::class, 'resetPassword']);
        Route::patch('{id}/status', [KaderUserController::class, 'updateStatus']);
    });

    // Unified Dashboard for Admin, Dinkes, Puskesmas, Analis
    Route::middleware('role:admin,dinkes,puskesmas,analis')->group(function (): void {
        Route::get('admin/dashboard', [DashboardController::class, 'admin']);
    });

    // Read-only Master Regions for Admin, Dinkes, Puskesmas
    Route::middleware('role:admin,dinkes,puskesmas')->prefix('admin/master/regions')->group(function (): void {
        Route::get('', [RegionController::class, 'index']);
        Route::get('{level}/{regionId}', [RegionController::class, 'show']);
    });

    // -------------------------------------------------------------
    // ADMIN ONLY MANAGEMENT ROUTES
    // -------------------------------------------------------------
    Route::middleware('role:admin')->group(function (): void {

        // RBAC
        Route::prefix('admin/rbac')->group(function (): void {
            Route::get('roles', [RbacController::class, 'roles']);
            Route::post('roles', [RbacController::class, 'storeRole']);
            Route::put('roles/{role:code}', [RbacController::class, 'updateRole']);
            Route::delete('roles/{role:code}', [RbacController::class, 'destroyRole']);
            Route::get('menus', [RbacController::class, 'menus']);
            Route::get('matrix', [RbacController::class, 'matrix']);
            Route::put('matrix', [RbacController::class, 'sync']);
        });

        // Settings & Periods
        Route::prefix('admin/settings/periods')->group(function (): void {
            Route::post('', [PeriodController::class, 'store']);
            Route::put('{period}', [PeriodController::class, 'update']);
            Route::patch('{period}/status', [PeriodController::class, 'updateStatus']);
        });

        // Master Regions (write operations restricted to admin)
        Route::prefix('admin/master/regions')->group(function (): void {
            Route::post('', [RegionController::class, 'store']);
            Route::post('import', [RegionController::class, 'import']);
            Route::put('{level}/{regionId}', [RegionController::class, 'update']);
            Route::delete('{level}/{regionId}', [RegionController::class, 'destroy']);
        });

        // Master Faskes
        Route::prefix('admin/master/faskes')->group(function (): void {
            Route::get('stats', [FaskesController::class, 'stats']);
            Route::get('', [FaskesController::class, 'index']);
            Route::post('', [FaskesController::class, 'store']);
            Route::get('{id}', [FaskesController::class, 'show']);
            Route::put('{id}', [FaskesController::class, 'update']);
            Route::delete('{id}', [FaskesController::class, 'destroy']);

            Route::get('{id}/villages', [FaskesController::class, 'villages']);
            Route::post('{id}/villages', [FaskesController::class, 'addVillage']);
            Route::delete('{id}/villages/{villageId}', [FaskesController::class, 'removeVillage']);
            Route::get('{id}/kaders', [FaskesController::class, 'kaders']);
        });

        // Master Questions
        Route::prefix('admin/master/questions')->group(function (): void {
            Route::get('builder', [AdminSurveyBuilderController::class, 'getBuilderData']);
            Route::get('', [QuestionController::class, 'index']);
            Route::post('', [QuestionController::class, 'store']);
            Route::get('{id}', [QuestionController::class, 'show']);
            Route::put('{id}', [QuestionController::class, 'update']);
            Route::delete('{id}', [QuestionController::class, 'destroy']);
        });

        // Unified Survey Builder
        Route::prefix('admin/master/survey-builder')->group(function (): void {
            Route::get('data', [AdminSurveyBuilderController::class, 'getBuilderData']);
            Route::post('question', [AdminSurveyBuilderController::class, 'saveQuestion']);
            Route::delete('item/{itemId}', [AdminSurveyBuilderController::class, 'deleteItem']);
            Route::post('section', [AdminSurveyBuilderController::class, 'saveSection']);
            Route::delete('section/{sectionId}', [AdminSurveyBuilderController::class, 'deleteSection']);
            Route::put('reorder', [AdminSurveyBuilderController::class, 'reorderItems']);
            Route::put('scoring', [AdminSurveyBuilderController::class, 'saveScoring']);
            Route::post('duplicate', [AdminSurveyBuilderController::class, 'duplicateQuestionnaire']);
            Route::get('validate/{questionnaireId}', [AdminSurveyBuilderController::class, 'validateQuestionnaire']);
            Route::post('publish/{questionnaireId}', [AdminSurveyBuilderController::class, 'publishQuestionnaire']);
            Route::post('simulate', [AdminSurveyBuilderController::class, 'simulateScore']);
        });

        // Master Indicators (Step 5)
        Route::prefix('admin/master/indicators')->group(function (): void {
            Route::get('', [AdminIndicatorController::class, 'index']);
            Route::post('', [AdminIndicatorController::class, 'store']);
            Route::get('{id}', [AdminIndicatorController::class, 'show']);
            Route::put('{id}', [AdminIndicatorController::class, 'update']);
            Route::delete('{id}', [AdminIndicatorController::class, 'destroy']);
        });

        // Master Scoring Configs & Rules & Tiers (Step 5)
        Route::prefix('admin/master/scoring-configs')->group(function (): void {
            Route::get('', [AdminScoringConfigController::class, 'index']);
            Route::post('', [AdminScoringConfigController::class, 'store']);
            Route::get('{id}', [AdminScoringConfigController::class, 'show']);
            Route::put('{id}', [AdminScoringConfigController::class, 'update']);
            Route::delete('{id}', [AdminScoringConfigController::class, 'destroy']);

            Route::post('{id}/rules', [AdminScoringConfigController::class, 'storeRule']);
            Route::post('{id}/tiers', [AdminScoringConfigController::class, 'storeTier']);
        });

        Route::put('admin/master/scoring-rules/{id}', [AdminScoringConfigController::class, 'updateRule']);
        Route::delete('admin/master/scoring-rules/{id}', [AdminScoringConfigController::class, 'destroyRule']);

        Route::put('admin/master/scoring-tiers/{id}', [AdminScoringConfigController::class, 'updateTier']);
        Route::delete('admin/master/scoring-tiers/{id}', [AdminScoringConfigController::class, 'destroyTier']);

        // Question Dependencies & Branching (Step 5)
        Route::prefix('admin/master/question-dependencies')->group(function (): void {
            Route::get('', [AdminQuestionDependencyController::class, 'index']);
            Route::get('options', [AdminQuestionDependencyController::class, 'options']);
            Route::post('', [AdminQuestionDependencyController::class, 'store']);
            Route::put('{id}', [AdminQuestionDependencyController::class, 'update']);
            Route::delete('{id}', [AdminQuestionDependencyController::class, 'destroy']);
        });
        Route::post('admin/master/sections', [AdminQuestionDependencyController::class, 'storeSection']);

        // User Management
        Route::prefix('admin/users/admin')->group(function (): void {
            Route::get('', [AdminUserController::class, 'index']);
            Route::post('', [AdminUserController::class, 'store']);
            Route::get('{id}', [AdminUserController::class, 'show']);
            Route::put('{id}', [AdminUserController::class, 'update']);
            Route::post('{id}/reset-password', [AdminUserController::class, 'resetPassword']);
            Route::patch('{id}/status', [AdminUserController::class, 'updateStatus']);
        });

        // Interventions Admin & Puskesmas Monitoring
        Route::prefix('admin/surveys/interventions')->group(function (): void {
            Route::get('options', [InterventionMonitoringController::class, 'options']);
            Route::get('', [InterventionMonitoringController::class, 'index']);
            Route::post('', [AdminInterventionController::class, 'store']);
            Route::put('{id}', [AdminInterventionController::class, 'update']);
            Route::delete('{id}', [AdminInterventionController::class, 'destroy']);
        });
    });

    // -------------------------------------------------------------
    // UNIFIED SURVEI DATABASE & VALIDATION (Admin, Puskesmas & Dinkes)
    // -------------------------------------------------------------
    Route::middleware('role:admin,puskesmas,dinkes')->group(function (): void {
        Route::prefix('surveys/records')->group(function (): void {
            Route::get('options', [SurveyDatabaseController::class, 'options']);
            Route::get('', [SurveyDatabaseController::class, 'records']);
            Route::get('{surveyId}', [SurveyDatabaseController::class, 'show']);
        });
    });

    Route::middleware('role:admin,dinkes')->group(function (): void {
        Route::post('surveys/records/{surveyId}/validate-dinkes', [SurveyDatabaseController::class, 'validateDinkes']);
    });

    // -------------------------------------------------------------
    // SURVEI VOID, VALIDASI PUSKESMAS & INTERVENTION MONITORING (Admin & Puskesmas)
    // -------------------------------------------------------------
    Route::middleware('role:admin,puskesmas')->group(function (): void {
        Route::prefix('surveys/records')->group(function (): void {
            Route::post('{surveyId}/void', [SurveyDatabaseController::class, 'void']);
            Route::post('{surveyId}/validate-puskesmas', [SurveyDatabaseController::class, 'validatePuskesmas']);
        });

        Route::prefix('interventions/cases')->group(function (): void {
            Route::get('options', [InterventionMonitoringController::class, 'options']);
            Route::get('', [InterventionMonitoringController::class, 'index']);
            Route::get('{caseId}', [InterventionCaseController::class, 'show']);
            Route::get('{caseId}/table-data', [InterventionCaseController::class, 'tableData']);
            Route::post('{caseId}/quick-resolve', [InterventionCaseController::class, 'quickResolve']);
            Route::post('{caseId}/reassign', [InterventionMonitoringController::class, 'reassign']);
            Route::post('{caseId}/cancel', [InterventionMonitoringController::class, 'cancel']);
            Route::post('{caseId}/reopen', [InterventionMonitoringController::class, 'reopen']);
        });
    });

    // -------------------------------------------------------------
    // REPORTS (Menu-based authorization: Admin, Dinkes, Puskesmas, Analis, or role with menu)
    // -------------------------------------------------------------
    Route::middleware('menu:puskesmas-reports-desa,group-reports,puskesmas,admin')->prefix('puskesmas/reports')->group(function (): void {
        Route::get('desa/options', [PuskesmasReportDesaController::class, 'options']);
        Route::get('desa/stats', [PuskesmasReportDesaController::class, 'stats']);
        Route::get('desa', [PuskesmasReportDesaController::class, 'index']);
    });

    Route::middleware('menu:group-reports,admin-reports-survey-indicators,admin-reports-phs-kabupaten,admin-reports-iks-wilayah,admin-reports-survey-progress,dinkes-reports-aggregate,dinkes-reports-rankings,puskesmas-reports-desa,admin,dinkes,puskesmas,analis')->prefix('admin/reports')->group(function (): void {
        Route::get('desa/options', [PuskesmasReportDesaController::class, 'options']);
        Route::get('desa/stats', [PuskesmasReportDesaController::class, 'stats']);
        Route::get('desa', [PuskesmasReportDesaController::class, 'index']);

        Route::get('survey-progress/options', [AdminReportSurveyProgressController::class, 'options']);
        Route::get('survey-progress/stats', [AdminReportSurveyProgressController::class, 'stats']);
        Route::get('survey-progress', [AdminReportSurveyProgressController::class, 'index']);

        Route::get('survey-indicators/options', [AdminReportSurveyIndicatorsController::class, 'options']);
        Route::get('survey-indicators/stats', [AdminReportSurveyIndicatorsController::class, 'stats']);
        Route::get('survey-indicators', [AdminReportSurveyIndicatorsController::class, 'index']);

        Route::get('phs-kabupaten/options', [AdminReportPhsKabupatenController::class, 'options']);
        Route::get('phs-kabupaten/stats', [AdminReportPhsKabupatenController::class, 'stats']);
        Route::get('phs-kabupaten', [AdminReportPhsKabupatenController::class, 'index']);
        Route::get('phs-official-export', [AdminReportPhsOfficialExportController::class, 'export']);

        Route::get('iks/options', [AdminReportIksController::class, 'options']);
        Route::get('iks/stats', [AdminReportIksController::class, 'stats']);
        Route::get('iks', [AdminReportIksController::class, 'index']);

        Route::get('rankings/options', [AdminReportRankingsController::class, 'options']);
        Route::get('rankings/stats', [AdminReportRankingsController::class, 'stats']);
        Route::get('rankings', [AdminReportRankingsController::class, 'index']);
    });

    // -------------------------------------------------------------
    // KADER ROUTES (Surveyor & Intervensi)
    // -------------------------------------------------------------
    Route::middleware('role:admin,kader,puskesmas')->group(function (): void {
        Route::prefix('surveys/import')->group(function (): void {
            Route::get('template', [SurveyImportController::class, 'template']);
            Route::post('', [SurveyImportController::class, 'import']);
        });
        Route::prefix('kader/surveys')->group(function (): void {
            Route::get('questions', [SurveyController::class, 'questions']);
            Route::post('check-nik', [SurveyController::class, 'checkNik']);
            Route::get('history', [SurveyController::class, 'history']);
            Route::get('history/{surveyId}', [SurveyController::class, 'historyDetail']);
            Route::post('', [SurveyController::class, 'store']);
            Route::put('{surveyId}', [SurveyController::class, 'update']);
        });

        Route::prefix('kader/interventions')->group(function (): void {
            Route::get('cases', [InterventionCaseController::class, 'index']);
            Route::get('cases/{caseId}', [InterventionCaseController::class, 'show']);
            Route::get('cases/{caseId}/table-data', [InterventionCaseController::class, 'tableData']);
            Route::post('cases/{caseId}/quick-resolve', [InterventionCaseController::class, 'quickResolve']);
            Route::post('cases/{caseId}/schedule', [InterventionCaseController::class, 'schedule']);
            Route::post('cases/{caseId}/visits', [InterventionCaseController::class, 'recordVisit']);
            Route::get('cases/{caseId}/reassess-form', [InterventionCaseController::class, 'reassessForm']);
            Route::post('cases/{caseId}/reassess', [InterventionCaseController::class, 'reassess']);

            // Legacy backward compatibility
            Route::get('', [InterventionController::class, 'index']);
            Route::get('log', [InterventionController::class, 'log']);
            Route::post('', [InterventionController::class, 'store']);
            Route::post('{id}/resolve', [InterventionController::class, 'resolve']);
        });

        Route::get('kader/dashboard', [DashboardController::class, 'kader']);
    });

    Route::middleware('role:admin,kader')->group(function (): void {
        Route::apiResource('kader/profile/wilayah', WilayahController::class)->except(['show']);
    });

    // -------------------------------------------------------------
    // PUSKESMAS & DINKES ACTIONS
    // -------------------------------------------------------------
    Route::middleware('role:admin,puskesmas')->group(function (): void {
        Route::prefix('puskesmas/surveys')->group(function (): void {
            Route::get('import-template', [SurveyImportController::class, 'template']);
            Route::post('import', [SurveyImportController::class, 'import']);
            Route::get('verification', function () {
                return response()->json([
                    'message' => 'Alur verifikasi manual telah dinonaktifkan. Data survei terintegrasi langsung ke Database Survei.',
                ], 410);
            });
            Route::post('verification/{id}/decision', function () {
                return response()->json([
                    'message' => 'Alur verifikasi manual telah dinonaktifkan.',
                ], 410);
            });
        });
        Route::get('puskesmas/dashboard', [DashboardController::class, 'puskesmas']);
    });

    Route::middleware('role:admin,dinkes')->group(function (): void {
        Route::get('dinkes/dashboard', [DashboardController::class, 'dinkes']);
    });
});
