<?php

namespace App\Notifications\Channels;

use App\Enums\WebPushDeliveryResult;
use Minishlink\WebPush\MessageSentReport;

/**
 * Classifies one minishlink delivery report.
 *
 * HTTP failures and transport failures both arrive here as reports (the
 * underlying Guzzle client rejects non-2xx responses and connection
 * errors, and minishlink converts them into reports), so classification
 * only ever reads the report; a missing response means the request never
 * reached an HTTP response (timeout, DNS, TLS, ...) and is transient.
 */
class WebPushReportClassifier
{
    public static function classify(MessageSentReport $report): WebPushDeliveryResult
    {
        if ($report->isSuccess()) {
            return WebPushDeliveryResult::Success;
        }

        $status = $report->getResponse()?->getStatusCode();

        if ($status === null) {
            return WebPushDeliveryResult::Transient;
        }

        if ($report->isSubscriptionExpired()) {
            return WebPushDeliveryResult::Expired;
        }

        if ($status === 401 || $status === 403) {
            return WebPushDeliveryResult::AuthenticationConfiguration;
        }

        if ($status === 429 || $status >= 500) {
            return WebPushDeliveryResult::Transient;
        }

        return WebPushDeliveryResult::Permanent;
    }
}
