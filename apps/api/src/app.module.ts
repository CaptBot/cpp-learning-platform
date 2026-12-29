import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { CoursesController } from './courses/courses.controller';
import { SubmissionsController } from './submissions/submissions.controller';
import { ProgressController } from './progress/progress.controller';
import { AdminController } from './admin/admin.controller';
import { ProfileController } from './profile/profile.controller';
import { AiService } from './ai/ai.service';
import { AiAdminController, AiController } from './ai/ai.controller';
@Module({
  controllers: [AuthController, CoursesController, SubmissionsController, ProgressController, AdminController, ProfileController, AiController, AiAdminController],
  providers: [AuthService, AiService],
})
export class AppModule {}
