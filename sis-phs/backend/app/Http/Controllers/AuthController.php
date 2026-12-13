<?php

namespace App\Http\Controllers;

use App\Http\Requests\ForgotPasswordRequest;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\ResetPasswordRequest;
use App\Models\User;
use App\Services\ActivityLogService;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function __construct(
        private readonly AuthService $authService,
        private readonly ActivityLogService $activityLogService,
    ) {
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $payload = $this->authService->login(
            $request->validated('username'),
            $request->validated('password'),
            $request->input('device_name', 'web'),
        );

        $this->activityLogService->log(
            User::query()->find($payload['user']['id']),
            'auth.login',
            'user',
            $payload['user']['id'],
            ['username' => $payload['user']['username']],
            $request
        );

        return response()->json($payload);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();

        return response()->json(['message' => 'Logout berhasil.']);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()?->loadMissing(['role', 'district', 'puskesmas', 'village']);

        return response()->json([
            ...$this->authService->buildMePayload($user),
            'token_expires_at' => $this->authService->expiryForToken($user->currentAccessToken())?->toIso8601String(),
        ]);
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        // Password resets are performed by an administrator. Never disclose reset tokens
        // or whether an account exists.
        return response()->json([
            'message' => 'Untuk mengatur ulang password, silakan hubungi administrator SIS-PHS.',
        ]);
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $this->authService->resetPassword(
            $request->validated('username'),
            $request->validated('token'),
            $request->validated('password'),
        );

        return response()->json(['message' => 'Password berhasil direset.']);
    }
}
