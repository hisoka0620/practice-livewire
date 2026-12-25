<?php

namespace Tests\Unit\Notifications;

use App\Enums\WebPushDeliveryResult;
use App\Notifications\Channels\WebPushReportClassifier;
use GuzzleHttp\Psr7\Request;
use GuzzleHttp\Psr7\Response;
use Minishlink\WebPush\MessageSentReport;
use PHPUnit\Framework\TestCase;

class WebPushReportClassifierTest extends TestCase
{
    public function test_it_classifies_successful_reports(): void
    {
        $this->assertSame(
            WebPushDeliveryResult::Success,
            WebPushReportClassifier::classify($this->report(201, true)),
        );
    }

    public function test_it_classifies_expired_subscriptions(): void
    {
        $this->assertSame(
            WebPushDeliveryResult::Expired,
            WebPushReportClassifier::classify($this->report(404)),
        );
        $this->assertSame(
            WebPushDeliveryResult::Expired,
            WebPushReportClassifier::classify($this->report(410)),
        );
    }

    public function test_it_classifies_transient_http_failures(): void
    {
        $this->assertSame(
            WebPushDeliveryResult::Transient,
            WebPushReportClassifier::classify($this->report(429)),
        );
        $this->assertSame(
            WebPushDeliveryResult::Transient,
            WebPushReportClassifier::classify($this->report(500)),
        );
        $this->assertSame(
            WebPushDeliveryResult::Transient,
            WebPushReportClassifier::classify($this->report(503)),
        );
    }

    public function test_it_classifies_missing_response_as_transient(): void
    {
        $report = new MessageSentReport(
            new Request('POST', 'https://example.test/endpoint'),
            null,
            false,
            'Connection refused',
        );

        $this->assertSame(
            WebPushDeliveryResult::Transient,
            WebPushReportClassifier::classify($report),
        );
    }

    public function test_it_distinguishes_authentication_failures(): void
    {
        $this->assertSame(
            WebPushDeliveryResult::AuthenticationConfiguration,
            WebPushReportClassifier::classify($this->report(401)),
        );
        $this->assertSame(
            WebPushDeliveryResult::AuthenticationConfiguration,
            WebPushReportClassifier::classify($this->report(403)),
        );
    }

    public function test_it_classifies_other_client_errors_as_permanent(): void
    {
        $this->assertSame(
            WebPushDeliveryResult::Permanent,
            WebPushReportClassifier::classify($this->report(400)),
        );
        $this->assertSame(
            WebPushDeliveryResult::Permanent,
            WebPushReportClassifier::classify($this->report(422)),
        );
    }

    private function report(int $status, bool $success = false): MessageSentReport
    {
        return new MessageSentReport(
            new Request('POST', 'https://example.test/endpoint'),
            new Response($status),
            $success,
            $success ? 'OK' : 'HTTP '.$status,
        );
    }
}
