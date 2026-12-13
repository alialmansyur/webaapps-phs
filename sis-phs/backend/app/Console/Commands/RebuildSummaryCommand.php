<?php

namespace App\Console\Commands;

use App\Models\Period;
use App\Models\Survey;
use App\Services\DynamicScoringEngineService;
use Illuminate\Console\Command;

class RebuildSummaryCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'summary:rebuild {period? : ID atau tahun periode}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Rebuild scoring summaries from surveys for a given period or all active periods';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $periodArg = $this->argument('period');

        $periodQuery = Period::query();
        if ($periodArg) {
            $periodQuery->where(function ($q) use ($periodArg) {
                $q->where('id', $periodArg)
                  ->orWhere('year', $periodArg);
            });
        }

        $periods = $periodQuery->get();
        if ($periods->isEmpty()) {
            $this->error("Periode tidak ditemukan: {$periodArg}");
            return 1;
        }

        $engine = new DynamicScoringEngineService();

        foreach ($periods as $period) {
            $this->info("Memproses periode {$period->name} (ID: {$period->id})...");

            $surveys = Survey::where('period_id', $period->id)
                ->where('status', '!=', 'DRAFT')
                ->orderBy('submitted_at', 'asc')
                ->orderBy('created_at', 'asc')
                ->get();

            $total = $surveys->count();
            $this->info("Ditemukan {$total} survei.");

            $bar = $this->output->createProgressBar($total);
            $bar->start();

            foreach ($surveys as $survey) {
                try {
                    $engine->evaluateSurvey($survey);
                } catch (\Throwable $e) {
                    $this->error("\nError memproses survei {$survey->id}: " . $e->getMessage());
                }
                $bar->advance();
            }

            $bar->finish();
            $this->newLine();
        }

        $this->info("Rebuild summary selesai!");
        return 0;
    }
}
