<?php

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;

Route::any('{path}', function ($path) {
    $express = rtrim(config('services.express.url', env('EXPRESS_API_URL', env('BACKEND_URL', 'http://localhost:4000'))), '/');
    $token   = config('services.express.token', env('EXPRESS_INTERNAL_TOKEN', env('INTERNAL_TOKEN', 'tekna-internal-secret-2026')));

    $queryString = request()->getQueryString();
    $url = $express . '/api/' . $path . ($queryString ? '?' . $queryString : '');

    $headers = [
        'X-Internal-Token' => $token,
        'Accept'           => request()->header('Accept', 'application/json'),
    ];

    if ($auth = request()->header('Authorization')) {
        $headers['Authorization'] = $auth;
    }

    if (auth()->check()) {
        $headers['X-User-Id'] = auth()->id();
        $headers['X-User-Role'] = auth()->user()->role?->name ?? '';
    }

    $method  = request()->method();
    $payload = [];

    if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'])) {
        $contentType = request()->header('Content-Type', '');

        if (str_contains($contentType, 'multipart/form-data')) {
            $payload = ['multipart' => collect(request()->all())->map(function ($value, $key) {
                if (request()->hasFile($key)) {
                    $file = request()->file($key);
                    return [
                        'name'     => $key,
                        'contents' => fopen($file->getRealPath(), 'r'),
                        'filename' => $file->getClientOriginalName(),
                    ];
                }
                return ['name' => $key, 'contents' => is_scalar($value) ? (string) $value : json_encode($value)];
            })->values()->all()];
        } else {
            $headers['Content-Type'] = 'application/json';
            $payload = ['json' => request()->all()];
        }
    }

    try {
        $response = Http::withHeaders($headers)
            ->timeout(30)
            ->send($method, $url, $payload);

        $laravelResponse = response(
            $response->body(),
            $response->status()
        )->header('Content-Type', $response->header('Content-Type') ?: 'application/json');

        if ($disposition = $response->header('Content-Disposition')) {
            $laravelResponse->header('Content-Disposition', $disposition);
        }

        return $laravelResponse;

    } catch (\Illuminate\Http\Client\ConnectionException $e) {
        return response()->json([
            'success' => false,
            'message' => 'Express API tidak dapat dihubungi: ' . $e->getMessage(),
        ], 502);
    }
})->where('path', '.*');