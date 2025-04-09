import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  ShoppingBag
} from "lucide-react";
import { Hazard } from "@shared/schema";
import { getAffiliateProductByType, findAffiliateProductForText, AffiliateProduct } from "@shared/affiliate-links";

interface AnalysisResultProps {
  filename: string;
  roomType: string;
  riskLevel: number;
  hazards: Hazard[];
  imageUrl?: string;
  image_data?: string;
}

const AnalysisResult: React.FC<AnalysisResultProps> = ({
  filename,
  roomType,
  riskLevel,
  hazards,
  imageUrl,
  image_data,
}) => {
  // Helper function to format room type
  const formatRoomType = (type: string) => {
    return type
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  // Helper function to get risk level class and text
  const getRiskLevelInfo = (level: number) => {
    if (level >= 7) {
      return {
        className: "bg-red-500 bg-opacity-15 text-red-500",
        text: "High Risk",
      };
    } else if (level >= 4) {
      return {
        className: "bg-orange-500 bg-opacity-15 text-orange-500",
        text: "Medium Risk",
      };
    } else {
      return {
        className: "bg-green-500 bg-opacity-15 text-green-500",
        text: "Low Risk",
      };
    }
  };

  const riskLevelInfo = getRiskLevelInfo(riskLevel);
  
  // Use imageUrl or image_data from database
  const imageSource = imageUrl || image_data;

  return (
    <div className="mb-8 pb-8 border-b border-gray-200 last:border-0 last:mb-0 last:pb-0">
      <div className="flex flex-col sm:flex-row gap-6">
        <div className="sm:w-1/3">
          <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
            {imageSource ? (
              <img
                src={imageSource}
                alt={`${formatRoomType(roomType)} photo`}
                className="object-cover h-full w-full"
              />
            ) : (
              <div className="flex items-center justify-center h-full w-full bg-gray-200">
                <p className="text-gray-500">No preview available</p>
              </div>
            )}
          </div>
          <div className="mt-3">
            <div className="flex justify-between items-center">
              <h3 className="font-medium text-gray-900">
                {formatRoomType(roomType)}
              </h3>
              <span
                className={`px-2 py-1 ${riskLevelInfo.className} rounded text-xs font-medium`}
              >
                {riskLevelInfo.text} ({riskLevel}/10)
              </span>
            </div>
          </div>
        </div>

        <div className="sm:w-2/3">
          <h4 className="text-lg font-medium text-gray-900 mb-3">
            Hazards & Recommendations
          </h4>
          
          <div className="overflow-hidden rounded-md border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Hazard
                  </th>
                  <th scope="col" className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Risk Level
                  </th>
                  <th scope="col" className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Recommendation
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {/* Sort hazards by risk level, highest first */}
                {[...hazards].sort((a, b) => b.risk_level - a.risk_level).map((hazard, index) => {
                  const hazardRiskInfo = getRiskLevelInfo(hazard.risk_level);
                  
                  return (
                    <tr key={index}>
                      <td className="py-4 px-4">
                        <div className="flex items-start">
                          <AlertCircle className="h-5 w-5 text-red-500 mt-0.5 flex-shrink-0" />
                          <p className="ml-2 text-sm text-gray-700">{hazard.description}</p>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <span className={`px-2 py-1 ${hazardRiskInfo.className} rounded text-xs font-medium`}>
                          {hazard.risk_level}/10
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-start">
                          <CheckCircle2 className="h-5 w-5 text-green-500 mt-0.5 flex-shrink-0" />
                          <div className="ml-2">
                            <p className="text-sm text-gray-700">{hazard.recommendation}</p>
                            
                            {(() => {
                              // First try to use the existing affiliate product if available
                              if (hazard.affiliate_product) {
                                return (
                                  <div className="mt-2">
                                    <a 
                                      href={hazard.affiliate_product.link} 
                                      target="_blank" 
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center text-xs text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded transition-colors duration-200"
                                    >
                                      <ShoppingBag className="h-3 w-3 mr-1" />
                                      View {hazard.affiliate_product.description}
                                    </a>
                                  </div>
                                );
                              }
                              
                              // If no affiliate product, try to find one based on recommendation text
                              const recommendedProduct = findAffiliateProductForText(hazard.recommendation);
                              if (recommendedProduct) {
                                return (
                                  <div className="mt-2">
                                    <a 
                                      href={recommendedProduct.link} 
                                      target="_blank" 
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center text-xs text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded transition-colors duration-200"
                                    >
                                      <ShoppingBag className="h-3 w-3 mr-1" />
                                      View {recommendedProduct.description}
                                    </a>
                                  </div>
                                );
                              }
                              
                              // If still no product found, add a fallback based on room type
                              const roomProductMap: Record<string, string> = {
                                'kitchen': 'stove_knob_lock',
                                'bathroom': 'toilet_lock',
                                'living_room': 'corner_protector',
                                'bedroom': 'furniture_anchor',
                                'nursery': 'furniture_anchor',
                                'hallway': 'baby_gate_pressure',
                                'stairs': 'baby_gate_stairs',
                                'yard': 'baby_gate_pressure',
                                'playroom': 'corner_protector',
                                'dining_room': 'corner_protector',
                                'laundry': 'appliance_lock',
                                'default': 'outlet_cover'
                              };
                              
                              const defaultProductType = roomProductMap[roomType] || roomProductMap['default'];
                              const defaultProduct = getAffiliateProductByType(defaultProductType);
                              
                              if (defaultProduct) {
                                return (
                                  <div className="mt-2">
                                    <a 
                                      href={defaultProduct.link} 
                                      target="_blank" 
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center text-xs text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded transition-colors duration-200"
                                    >
                                      <ShoppingBag className="h-3 w-3 mr-1" />
                                      Also consider: {defaultProduct.description}
                                    </a>
                                  </div>
                                );
                              }
                              
                              return null;
                            })()}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalysisResult;
