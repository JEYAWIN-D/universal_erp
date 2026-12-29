import { Controller, Get, MiddlewareConsumer, Module, NestModule, RequestMethod, UnauthorizedException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { PrismaClient, newUuidV7 } from '@custom-erp/db';
import { AuthService } from './modules/iam/auth.service.js';
import { PolicyService } from './modules/iam/policy.service.js';
import { AuditService } from './modules/audit/audit.service.js';
import { NumberSeriesService } from './modules/config/number-series.service.js';
import { WorkflowService } from './modules/workflow/workflow.service.js';
import { PostingService } from './modules/finance/posting.service.js';
import { PurchaseOrderRepository } from './modules/procurement/purchase-order.repository.js';
import { PurchaseOrderService } from './modules/procurement/purchase-order.service.js';
import { PurchaseOrderController } from './modules/procurement/purchase-order.controller.js';
import { SetupService } from './modules/org/setup.service.js';
import { SetupController } from './modules/org/setup.controller.js';
import { OrgMasterService } from './modules/org/org-master.service.js';
import { OrgMasterController } from './modules/org/org-master.controller.js';
import { PartyMasterService } from './modules/org/party-master.service.js';
import { PartyMasterController } from './modules/org/party-master.controller.js';
import { FinanceRepository } from './modules/finance/finance.repository.js';
import { FinanceService } from './modules/finance/finance.service.js';
import { FinanceController } from './modules/finance/finance.controller.js';
import { InventoryService } from './modules/inventory/inventory.service.js';
import { ReservationService } from './modules/inventory/reservation.service.js';
import { InventoryController } from './modules/inventory/inventory.controller.js';
import { GrnInvoiceService } from './modules/procurement/grn-invoice.service.js';
import { GrnInvoiceController } from './modules/procurement/grn-invoice.controller.js';
import { TaxEngineService } from './modules/sales/tax-engine.service.js';
import { SalesService } from './modules/sales/sales.service.js';
import { SalesController } from './modules/sales/sales.controller.js';
import { PayrollService } from './modules/hrms/payroll.service.js';
import { HrmsController } from './modules/hrms/hrms.controller.js';
import { OperationsService } from './modules/operations/operations.service.js';
import { OperationsController } from './modules/operations/operations.controller.js';
import { WeighmentService } from './modules/operations/weighment.service.js';
import { WeighmentController } from './modules/operations/weighment.controller.js';
import { MaterialRequirementService } from './modules/operations/mrp.service.js';
import { ProductionExecutionService } from './modules/operations/production-execution.service.js';
import { MrpExecutionController } from './modules/operations/mrp-execution.controller.js';
import { QualityService } from './modules/operations/quality.service.js';
import { PackingDispatchService } from './modules/operations/packing-dispatch.service.js';
import { QualityDispatchController } from './modules/operations/quality-dispatch.controller.js';
import { ManufacturingCostingService } from './modules/operations/manufacturing-costing.service.js';
import { ManufacturingCostingController } from './modules/operations/manufacturing-costing.controller.js';
import { UniversalProductionService } from './modules/operations/universal-production.service.js';
import { UniversalProductionController } from './modules/operations/universal-production.controller.js';
import { CalendarService } from './modules/calendar/calendar.service.js';
import { CalendarController } from './modules/calendar/calendar.controller.js';
import { TraceabilityService } from './modules/traceability/traceability.service.js';
import { TraceabilityController } from './modules/traceability/traceability.controller.js';
import { SecurityService } from './modules/security/security.service.js';
import { SecurityController } from './modules/security/security.controller.js';
import { DocumentStudioService } from './modules/documents/document-studio.service.js';
import { DocumentStudioController } from './modules/documents/document-studio.controller.js';
import { EhsWorkplaceService } from './modules/operations/ehs-workplace.service.js';
import { EhsWorkplaceController } from './modules/operations/ehs-workplace.controller.js';
import { ReportingService } from './modules/reporting/reporting.service.js';
import { ReportingController } from './modules/reporting/reporting.controller.js';
import { NotificationService } from './modules/notifications/notification.service.js';
import { EInvoiceWebhookService } from './modules/integrations/einvoice-webhook.service.js';
import { IntegrationsController } from './modules/integrations/integrations.controller.js';
import { GovernanceService } from './modules/governance/governance.service.js';
import { GovernanceController } from './modules/governance/governance.controller.js';
import { AuthController } from './modules/iam/auth.controller.js';
import { WorkflowController } from './modules/workflow/workflow.controller.js';
import { AuditController } from './modules/audit/audit.controller.js';
import { CustomFieldsService } from './modules/config/custom-fields.service.js';
import { ConfigController } from './modules/config/config.controller.js';
import { FilesService } from './modules/files/files.service.js';
import { FilesController } from './modules/files/files.controller.js';
import { RfqPaymentService } from './modules/procurement/rfq-payment.service.js';
import { RfqPaymentController } from './modules/procurement/rfq-payment.controller.js';
import { CrmService } from './modules/sales/crm.service.js';
import { CrmController } from './modules/sales/crm.controller.js';
import { FinanceExtendedService } from './modules/finance/finance-extended.service.js';
import { FinanceExtendedController } from './modules/finance/finance-extended.controller.js';
import { NotificationsController } from './modules/notifications/notifications.controller.js';
import { LeavePerformanceService } from './modules/hrms/leave-performance.service.js';
import { LeavePerformanceController } from './modules/hrms/leave-performance.controller.js';
import { ExpenseService } from './modules/finance/expense.service.js';
import { ExpenseController } from './modules/finance/expense.controller.js';
import { ProjectsService } from './modules/projects/projects.service.js';
import { ProjectsController } from './modules/projects/projects.controller.js';
import { MaintenanceDocsService } from './modules/operations/maintenance-docs.service.js';
import { MaintenanceDocsController } from './modules/operations/maintenance-docs.controller.js';
import { SearchService } from './modules/reporting/search.service.js';
import { SearchController } from './modules/reporting/search.controller.js';
import { UsersController } from './modules/iam/users.controller.js';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  ready() {
    return { status: 'ready', timestamp: new Date().toISOString() };
  }
}

@Module({
  controllers: [
    HealthController,
    PurchaseOrderController,
    SetupController,
    OrgMasterController,
    FinanceController,
    InventoryController,
    GrnInvoiceController,
    SalesController,
    HrmsController,
    OperationsController,
    WeighmentController,
    MrpExecutionController,
    QualityDispatchController,
    ManufacturingCostingController,
    UniversalProductionController,
    CalendarController,
    TraceabilityController,
    SecurityController,
    DocumentStudioController,
    EhsWorkplaceController,
    ReportingController,
    IntegrationsController,
    GovernanceController,
    AuthController,
    WorkflowController,
    AuditController,
    ConfigController,
    FilesController,
    RfqPaymentController,
    CrmController,
    FinanceExtendedController,
    NotificationsController,
    LeavePerformanceController,
    ExpenseController,
    ProjectsController,
    MaintenanceDocsController,
    SearchController,
    UsersController,
    PartyMasterController,
  ],
  providers: [
    {
      provide: PrismaClient,
      useFactory: () => new PrismaClient(),
    },
    AuthService,
    PolicyService,
    AuditService,
    NumberSeriesService,
    WorkflowService,
    PostingService,
    PurchaseOrderRepository,
    PurchaseOrderService,
    SetupService,
    OrgMasterService,
    FinanceRepository,
    FinanceService,
    InventoryService,
    ReservationService,
    GrnInvoiceService,
    TaxEngineService,
    SalesService,
    PayrollService,
    OperationsService,
    WeighmentService,
    MaterialRequirementService,
    ProductionExecutionService,
    QualityService,
    PackingDispatchService,
    ManufacturingCostingService,
    UniversalProductionService,
    CalendarService,
    TraceabilityService,
    SecurityService,
    DocumentStudioService,
    EhsWorkplaceService,
    ReportingService,
    NotificationService,
    EInvoiceWebhookService,
    GovernanceService,
    CustomFieldsService,
    FilesService,
    RfqPaymentService,
    CrmService,
    FinanceExtendedService,
    LeavePerformanceService,
    ExpenseService,
    ProjectsService,
    MaintenanceDocsService,
    SearchService,
    PartyMasterService,
  ],
})
export class AppModule implements NestModule {
  constructor(private readonly authService: AuthService) {}

  configure(consumer: MiddlewareConsumer) {
    // Request ID middleware on all routes
    consumer
      .apply((req: Request, res: Response, next: NextFunction) => {
        const requestId = (req.headers['x-request-id'] as string) ?? newUuidV7();
        req.headers['x-request-id'] = requestId;
        res.setHeader('X-Request-Id', requestId);
        next();
      })
      .forRoutes('*');

    // JWT authentication middleware on /api/v1/*
    consumer
      .apply(async (req: Request & { actor?: unknown }, _res: Response, next: NextFunction) => {
        const url = req.originalUrl.split('?')[0] ?? '';
        if (
          url === '/api/v1/auth/login' ||
          url === '/api/v1/auth/refresh' ||
          url === '/api/v1/platform/login'
        ) {
          return next();
        }
        const authHeader = req.headers.authorization;
        if (!authHeader?.startsWith('Bearer ')) {
          return next(
            new UnauthorizedException({
              code: 'MISSING_BEARER_TOKEN',
              detail: 'Authorization Bearer token is required.',
            }),
          );
        }
        try {
          req.actor = await this.authService.verifyAccessToken(authHeader.slice(7));
          next();
        } catch (err) {
          next(err);
        }
      })
      .exclude(
        { path: 'health', method: RequestMethod.GET },
        { path: 'ready', method: RequestMethod.GET },
        { path: 'api/v1/auth/login', method: RequestMethod.POST },
        { path: 'api/v1/auth/refresh', method: RequestMethod.POST },
        { path: 'api/v1/platform/login', method: RequestMethod.POST },
      )
      .forRoutes('api/v1/*');
  }
}
