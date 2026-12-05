-- CreateEnum
CREATE TYPE "Category" AS ENUM ('POTHOLE', 'GARBAGE', 'WATER_LEAK', 'STREETLIGHT', 'DRAINAGE', 'OTHER');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AiSource" AS ENUM ('LLM', 'HEURISTIC');

-- CreateTable
CREATE TABLE "Complaint" (
    "id" TEXT NOT NULL,
    "trackingCode" TEXT NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "category" "Category" NOT NULL DEFAULT 'OTHER',
    "status" "Status" NOT NULL DEFAULT 'OPEN',
    "severity" INTEGER NOT NULL DEFAULT 1,
    "severityReason" VARCHAR(500),
    "aiSummary" VARCHAR(500),
    "aiConfidence" DOUBLE PRECISION,
    "aiSource" "AiSource",
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "address" VARCHAR(300),
    "reporterName" VARCHAR(120),
    "reporterContact" VARCHAR(200),
    "photoMime" VARCHAR(50),
    "photoBytes" BYTEA,
    "priorityScore" INTEGER NOT NULL DEFAULT 0,
    "supportCount" INTEGER NOT NULL DEFAULT 1,
    "duplicateOfId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "Complaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StatusEvent" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "fromStatus" "Status",
    "toStatus" "Status" NOT NULL,
    "note" VARCHAR(1000),
    "actor" VARCHAR(120) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StatusEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffMember" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "team" VARCHAR(120) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assignment" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "staffMemberId" TEXT NOT NULL,
    "assignedBy" VARCHAR(120) NOT NULL,
    "note" VARCHAR(1000),
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassignedAt" TIMESTAMP(3),

    CONSTRAINT "Assignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_trackingCode_key" ON "Complaint"("trackingCode");

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_clientRequestId_key" ON "Complaint"("clientRequestId");

-- CreateIndex
CREATE INDEX "Complaint_status_priorityScore_idx" ON "Complaint"("status", "priorityScore" DESC);

-- CreateIndex
CREATE INDEX "Complaint_category_status_idx" ON "Complaint"("category", "status");

-- CreateIndex
CREATE INDEX "Complaint_lat_lng_idx" ON "Complaint"("lat", "lng");

-- CreateIndex
CREATE INDEX "Complaint_createdAt_idx" ON "Complaint"("createdAt");

-- CreateIndex
CREATE INDEX "Complaint_duplicateOfId_idx" ON "Complaint"("duplicateOfId");

-- CreateIndex
CREATE INDEX "StatusEvent_complaintId_createdAt_idx" ON "StatusEvent"("complaintId", "createdAt");

-- CreateIndex
CREATE INDEX "StaffMember_team_active_idx" ON "StaffMember"("team", "active");

-- CreateIndex
CREATE INDEX "Assignment_complaintId_unassignedAt_idx" ON "Assignment"("complaintId", "unassignedAt");

-- CreateIndex
CREATE INDEX "Assignment_staffMemberId_unassignedAt_idx" ON "Assignment"("staffMemberId", "unassignedAt");

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "Complaint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatusEvent" ADD CONSTRAINT "StatusEvent_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_staffMemberId_fkey" FOREIGN KEY ("staffMemberId") REFERENCES "StaffMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
