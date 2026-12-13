<?php

namespace App\Http\Requests;

class UpdateKaderUserRequest extends KaderUserUpsertRequest
{
    public function rules(): array
    {
        return $this->kaderRules(false);
    }
}
