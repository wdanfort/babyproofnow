import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, Check, Dumbbell, Home } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface AnalyzedData {
  roomCount: number;
  photoCount: number;
  roomTypes: string[];
}

interface TopHazard {
  description: string;
  risk_level: number;
  recommendation: string;
  roomType?: string; // Added to associate hazard with room type
  roomId?: number;   // Added to uniquely identify the room analysis
}

interface ChildInformation {
  childAge: string | null;
  developmentStage: string | null;
  homeType: string | null;
}

interface AnalysisSummaryProps {
  analyzed: AnalyzedData;
  overallRiskLevel: number;
  topHazards: TopHazard[];
  topRecommendations: string[];
  childInfo: ChildInformation | null;
  isLoading: boolean;
}

const formatRoomType = (roomType: string): string => {
  return roomType
    .replace(/_/g, " ")
    .split(" ")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const getRiskLevelColor = (riskLevel: number): string => {
  if (riskLevel >= 8) return "bg-red-100 text-red-800 border-red-200";
  if (riskLevel >= 5) return "bg-yellow-100 text-yellow-800 border-yellow-200";
  return "bg-green-100 text-green-800 border-green-200";
};

const formatDevelopmentStage = (stage: string | null): string => {
  if (!stage) return "Not specified";
  return stage.charAt(0).toUpperCase() + stage.slice(1);
};

const formatHomeType = (type: string | null): string => {
  if (!type) return "Not specified";
  return type === "own" ? "Owned Home" : "Rental Property";
};

const formatChildAge = (age: string | null): string => {
  if (!age) return "Not specified";
  return age === "25+" ? "25+ months" : `${age} months`;
};

const AnalysisSummary: React.FC<AnalysisSummaryProps> = ({
  analyzed,
  overallRiskLevel,
  topHazards,
  topRecommendations,
  childInfo,
  isLoading,
}) => {
  if (isLoading) {
    return (
      <Card className="mb-6">
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-6 bg-gray-200 rounded w-3/4"></div>
            <div className="space-y-2">
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              <div className="h-4 bg-gray-200 rounded w-5/6"></div>
            </div>
            <div className="h-24 bg-gray-200 rounded"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mb-6">
      <CardContent className="p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-4">
          Your Safety Analysis Summary
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-blue-50 p-4 rounded-lg">
            <div className="font-medium text-gray-800 mb-1">Analyzed</div>
            <div className="text-xl font-bold text-blue-600">{analyzed.photoCount} photos</div>
            <div className="text-sm text-gray-600">
              {analyzed.roomCount} {analyzed.roomCount === 1 ? "room type" : "room types"}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {analyzed.roomTypes.map((type) => (
                <Badge key={type} variant="outline" className="bg-white">
                  {formatRoomType(type)}
                </Badge>
              ))}
            </div>
          </div>

          <div className={`p-4 rounded-lg border ${getRiskLevelColor(overallRiskLevel)}`}>
            <div className="font-medium text-gray-800 mb-1">Overall Risk Level</div>
            <div className="text-3xl font-bold">{overallRiskLevel}/10</div>
            <div className="text-sm mt-1">
              {overallRiskLevel >= 8
                ? "High risk - immediate action recommended"
                : overallRiskLevel >= 5
                ? "Medium risk - action recommended soon"
                : "Low risk - minor improvements needed"}
            </div>
          </div>

          {childInfo && (
            <div className="bg-purple-50 p-4 rounded-lg">
              <div className="font-medium text-gray-800 mb-1">Child Information</div>
              <div className="space-y-1 text-sm">
                <div className="flex items-center">
                  <span className="text-gray-600 mr-2">Age:</span>
                  <span className="font-medium">{formatChildAge(childInfo.childAge)}</span>
                </div>
                <div className="flex items-center">
                  <span className="text-gray-600 mr-2">Stage:</span>
                  <span className="font-medium">
                    {formatDevelopmentStage(childInfo.developmentStage)}
                  </span>
                </div>
                <div className="flex items-center">
                  <span className="text-gray-600 mr-2">Home:</span>
                  <span className="font-medium">{formatHomeType(childInfo.homeType)}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-gray-200 pt-4 mb-4">
          <h4 className="font-bold text-gray-800 flex items-center mb-3">
            <AlertTriangle className="h-5 w-5 mr-2 text-red-500" />
            Top Priority Hazards
          </h4>
          <div className="space-y-3">
            {topHazards.map((hazard, index) => (
              <div key={index} className="flex">
                <div className="flex-shrink-0 mr-3 mt-1">
                  <Badge variant="outline" className={getRiskLevelColor(hazard.risk_level)}>
                    {hazard.risk_level}/10
                  </Badge>
                </div>
                <div>
                  <div className="font-medium text-gray-800">{hazard.description}</div>
                  <div className="text-sm text-gray-600">{hazard.recommendation}</div>
                  {hazard.roomType && (
                    <div className="text-xs text-blue-600 mt-1">
                      Location: {formatRoomType(hazard.roomType)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-green-50 p-4 rounded-lg border border-green-100">
          <h4 className="font-bold text-gray-800 flex items-center mb-2">
            <Check className="h-5 w-5 mr-2 text-green-500" />
            Key Recommendations
          </h4>
          <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
            {topRecommendations.map((recommendation, index) => (
              <li key={index}>{recommendation}</li>
            ))}
          </ul>
        </div>

        <div className="mt-4 text-center border-t border-gray-200 pt-4">
          <p className="text-sm text-gray-600 italic">
            Enter your email below to receive the full detailed report with additional recommendations
            customized for your child's needs.
          </p>
        </div>
      </CardContent>
    </Card>
  );
};

export default AnalysisSummary;