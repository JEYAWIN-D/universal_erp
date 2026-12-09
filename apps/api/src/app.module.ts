import { Controller, Get, MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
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
import { PlatformService } from './modules/platform/platform.service.js';
import { PlatformController } from './modules/platform/platform.controller.js';
import { SetupService } from './modules/org/setup.service.js';
import { SetupController } from './modules/org/setup.controller.js';
import { OrgMasterService } from './modules/org/org-master.service.js';
import { OrgMasterController } from './modules/org/org-master.controller.js';
import { FinanceRepository } from './modules/finance/finance.repository.js';
import { FinanceService } from './modules/finance/finance.service.js';
import { FinanceController } from './modules/finance/finance.controller.js';
import { InventoryService } from './modules/inventory/inventory.service.js';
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
import { ReportingService } from './modules/reporting/reporting.service.js';
import { ReportingController } from './modules/reporting/reporting.controller.js';
import { NotificationService } from './modules/notifications/notification.service.js';
import { EInvoiceWebhookService } from './modules/integrations/einvoice-webhook.service.js';
import { IntegrationsController } from './modules/integrations/integrations.controller.js';
import { GovernanceService } from './modules/governance/governance.service.js';
import { GovernanceController } from './modules/governance/governance.controller.js';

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
    PlatformController,
    SetupController,
    OrgMasterController,
    FinanceController,
    InventoryController,
    GrnInvoiceController,
    SalesController,
    HrmsController,
    OperationsController,
    ReportingController,
    IntegrationsController,
    GovernanceController,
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
    PlatformService,
    SetupService,
    OrgMasterService,
    FinanceRepository,
    FinanceService,
    InventoryService,
    GrnInvoiceService,
    TaxEngineService,
    SalesService,
    PayrollService,
    OperationsService,
    ReportingService,
    NotificationService,
    EInvoiceWebhookService,
    GovernanceService,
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
        const authHeader = req.headers.authorization;
        if (!authHeader?.startsWith('Bearer ')) {
          return next(new Error('Missing Bearer token'));
        }
        try {
          req.actor = await this.authService.verifyAccessToken(authHeader.slice(7));
          next();
        } catch (err) {
          next(err);
        }
      })
      .exclude({ path: 'health', method: RequestMethod.GET }, { path: 'ready', method: RequestMethod.GET })
      .forRoutes('api/v1/*');
  }
}
