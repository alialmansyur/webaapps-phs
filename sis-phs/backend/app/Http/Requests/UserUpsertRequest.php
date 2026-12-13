<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

abstract class UserUpsertRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function baseRules(bool $isCreate): array
    {
        $userId = $this->route('id') ?? $this->route('user');

        return [
            'username' => ['required', 'string', 'max:255', Rule::unique('users', 'username')->ignore($userId)],
            'full_name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255', Rule::unique('users', 'email')->ignore($userId)],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => [$isCreate ? 'required' : 'nullable', 'string', 'min:8'],
            'is_active' => ['sometimes', 'boolean'],
            'must_reset_password' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'username.unique' => 'Username sudah digunakan akun lain.',
            'email.unique' => 'Email sudah digunakan akun lain.',
            'password.min' => 'Password minimal 8 karakter.',
            'puskesmas_id.required_if' => 'Puskesmas wajib dipilih untuk role Puskesmas.',
            'puskesmas_id.required' => 'Puskesmas wajib dipilih.',
            'village_id.required' => 'Desa wajib dipilih.',
            'kader_code.required' => 'Kode kader wajib diisi.',
            'kader_code.unique' => 'Kode kader sudah digunakan kader lain.',
        ];
    }
}
