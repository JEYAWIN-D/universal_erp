import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { ProjectsService } from './projects.service.js';

interface AuthenticatedRequest extends Request {
  actor: AuthenticatedActor;
}

@ApiTags('Project & Task Management')
@ApiBearerAuth()
@Controller('api/v1/projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.projects.listProjects(req.actor), meta: { requestId } };
  }

  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() body: { companyId: string; code: string; name: string; budgetAmount: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.projects.createProject(req.actor, body), meta: { requestId } };
  }

  @Post(':projectId/tasks')
  async addTask(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Body() body: { title: string; plannedHours: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.projects.addTask(req.actor, projectId, body), meta: { requestId } };
  }

  @Post('tasks/:taskId/timesheet')
  async logHours(
    @Req() req: AuthenticatedRequest,
    @Param('taskId') taskId: string,
    @Body() body: { hours: string },
  ) {
    const requestId = (req.headers['x-request-id'] as string) ?? 'req-unknown';
    return { data: await this.projects.logTimesheetHours(req.actor, taskId, body.hours), meta: { requestId } };
  }
}
