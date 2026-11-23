-- AlterTable
ALTER TABLE "Project" ADD COLUMN "budgetNotApplicable" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN "weeklyHours" DECIMAL(8,2);
