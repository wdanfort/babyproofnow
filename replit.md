# BabyProofNow

A web application that uses AI to help parents identify and address potential safety hazards for infants in their homes.

## Features
- Upload room photos analyzed by OpenAI Vision to identify room type, hazards, risk levels, and mitigation strategies
- Risk levels displayed as text labels: High (8-10), Medium (4-7), Low (1-3)
- Email reports sent via SendGrid with PDF attachment
- Amazon affiliate product recommendations
- Customizes analysis based on child's development stage and housing situation
- Images processed in-memory for privacy

## Tech Stack
- Frontend: React + TypeScript + Vite + Tailwind CSS + shadcn/ui
- Backend: Express.js + TypeScript
- Database: PostgreSQL via Drizzle ORM
- AI: OpenAI GPT-4 Vision
- Email: SendGrid
- PDF: PDFKit

## Key Files
- `server/routes.ts` - API routes
- `server/storage.ts` - Database storage interface
- `server/services/sendgrid.ts` - Email sending with PDF attachment
- `server/services/pdfGenerator.ts` - PDF report generation
- `server/services/hazardUtils.ts` - Hazard consolidation utilities
- `client/src/components/AnalysisResult.tsx` - Per-room hazard display
- `client/src/components/AnalysisSummary.tsx` - Summary view on review page
- `shared/schema.ts` - Drizzle schema and types

## Environment Variables Required
- `DATABASE_URL` - PostgreSQL connection string
- `OPENAI_API_KEY` - OpenAI API key for image analysis
- `SENDGRID_API_KEY` - SendGrid API key for email delivery

## GitHub Note
GitHub integration was dismissed by the user during setup. To push to GitHub in the future, reconnect via the Replit GitHub integration (OAuth flow). Alternatively, ask the user for a GitHub personal access token to store as a secret.
