import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { HealthController } from "./health.controller.js";
import { PlatformAuthController } from "./platform-auth/platform-auth.controller.js";
import { PlatformAuthService } from "./platform-auth/platform-auth.service.js";
import { PlatformDashboardController } from "./platform-dashboard/platform-dashboard.controller.js";
import { PlatformDashboardService } from "./platform-dashboard/platform-dashboard.service.js";
import { TenantAuthController } from "./tenant-auth/tenant-auth.controller.js";
import { TenantAuthService } from "./tenant-auth/tenant-auth.service.js";
import { TenantEntitlementsController } from "./tenant-auth/tenant-entitlements.controller.js";
import { TenantUsageController } from "./tenant-auth/tenant-usage.controller.js";
import { TenantInvoicingController } from "./tenant-workspace/tenant-invoicing.controller.js";
import { TenantInvoicingService } from "./tenant-workspace/tenant-invoicing.service.js";
import { TenantDeliveryChallansController } from "./tenant-workspace/tenant-delivery-challans.controller.js";
import { TenantDeliveryChallansService } from "./tenant-workspace/tenant-delivery-challans.service.js";
import { TenantEWaybillsController } from "./tenant-workspace/tenant-e-waybills.controller.js";
import { TenantEWaybillsService } from "./tenant-workspace/tenant-e-waybills.service.js";
import { TenantLeadJourneyController } from "./tenant-workspace/tenant-lead-journey.controller.js";
import { TenantLeadJourneyService } from "./tenant-workspace/tenant-lead-journey.service.js";
import { TenantOrderTrackingController } from "./tenant-workspace/tenant-order-tracking.controller.js";
import { TenantOrderTrackingService } from "./tenant-workspace/tenant-order-tracking.service.js";
import { TenantOutreachController } from "./tenant-workspace/tenant-outreach.controller.js";
import { TenantOutreachService } from "./tenant-workspace/tenant-outreach.service.js";
import { TenantCreditNotesController } from "./tenant-workspace/tenant-credit-notes.controller.js";
import { TenantCreditNotesService } from "./tenant-workspace/tenant-credit-notes.service.js";
import { TenantProformasController } from "./tenant-workspace/tenant-proformas.controller.js";
import { TenantProformasService } from "./tenant-workspace/tenant-proformas.service.js";
import { TenantQuotationsController } from "./tenant-workspace/tenant-quotations.controller.js";
import { TenantQuotationsService } from "./tenant-workspace/tenant-quotations.service.js";
import { TenantReportsController } from "./tenant-workspace/tenant-reports.controller.js";
import { TenantReportsService } from "./tenant-workspace/tenant-reports.service.js";
import { TenantSearchController } from "./tenant-workspace/tenant-search.controller.js";
import { TenantSearchService } from "./tenant-workspace/tenant-search.service.js";
import { TenantCustomersController } from "./tenant-workspace/tenant-customers.controller.js";
import { TenantCustomersService } from "./tenant-workspace/tenant-customers.service.js";
import { TenantAdminController } from "./tenant-workspace/tenant-admin.controller.js";
import { TenantAdminService } from "./tenant-workspace/tenant-admin.service.js";
import { TenantApiLogInterceptor } from "./tenant-workspace/tenant-api-log.interceptor.js";
import { TenantSettingsController } from "./tenant-workspace/tenant-settings.controller.js";
import { TenantSettingsService } from "./tenant-workspace/tenant-settings.service.js";
import { TenantSupportController } from "./tenant-workspace/tenant-support.controller.js";
import { TenantSupportService } from "./tenant-workspace/tenant-support.service.js";
import { PublicComplaintsController, TenantComplaintsController } from "./tenant-workspace/tenant-complaints.controller.js";
import { TenantComplaintsService } from "./tenant-workspace/tenant-complaints.service.js";
import { TenantWorkspaceController } from "./tenant-workspace/tenant-workspace.controller.js";
import { TenantWorkspaceService } from "./tenant-workspace/tenant-workspace.service.js";

@Module({
  controllers: [
    HealthController,
    PlatformAuthController,
    TenantAuthController,
    TenantEntitlementsController,
    TenantUsageController,
    TenantWorkspaceController,
    TenantCustomersController,
    TenantSettingsController,
    TenantAdminController,
    TenantSupportController,
    TenantComplaintsController,
    PublicComplaintsController,
    TenantInvoicingController,
    TenantDeliveryChallansController,
    TenantEWaybillsController,
    TenantLeadJourneyController,
    TenantOrderTrackingController,
    TenantOutreachController,
    TenantCreditNotesController,
    TenantProformasController,
    TenantQuotationsController,
    TenantReportsController,
    TenantSearchController,
    PlatformDashboardController,
  ],
  providers: [
    PlatformAuthService,
    TenantAuthService,
    TenantWorkspaceService,
    TenantCustomersService,
    TenantSettingsService,
    TenantAdminService,
    TenantApiLogInterceptor,
    { provide: APP_INTERCEPTOR, useExisting: TenantApiLogInterceptor },
    TenantSupportService,
    TenantComplaintsService,
    TenantInvoicingService,
    TenantDeliveryChallansService,
    TenantEWaybillsService,
    TenantLeadJourneyService,
    TenantOrderTrackingService,
    TenantOutreachService,
    TenantCreditNotesService,
    TenantProformasService,
    TenantQuotationsService,
    TenantReportsService,
    TenantSearchService,
    PlatformDashboardService,
  ],
})
export class AppModule {}
