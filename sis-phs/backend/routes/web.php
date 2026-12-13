<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'status' => 'success',
        'app' => config('app.name', 'SIS-PHS Backend'),
        'message' => 'SIS-PHS API Service is running.',
        'environment' => app()->environment(),
        'timestamp' => now()->toIso8601String(),
    ]);
});
