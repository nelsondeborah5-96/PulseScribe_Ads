pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract PulseScribeAds is ZamaEthereumConfig {
    
    struct CampaignData {
        string campaignName;                    
        euint32 encryptedClicks;        
        uint256 publicImpressions;          
        uint256 publicConversions;          
        string campaignDescription;            
        address campaignCreator;               
        uint256 campaignTimestamp;             
        uint32 decryptedClicks; 
        bool isVerified; 
    }
    

    mapping(string => CampaignData) public campaignData;
    
    string[] public campaignIds;
    
    event CampaignCreated(string indexed campaignId, address indexed creator);
    event DecryptionVerified(string indexed campaignId, uint32 decryptedClicks);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createCampaign(
        string calldata campaignId,
        string calldata campaignName,
        externalEuint32 encryptedClicks,
        bytes calldata inputProof,
        uint256 publicImpressions,
        uint256 publicConversions,
        string calldata campaignDescription
    ) external {
        require(bytes(campaignData[campaignId].campaignName).length == 0, "Campaign data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedClicks, inputProof)), "Invalid encrypted input");
        
        campaignData[campaignId] = CampaignData({
            campaignName: campaignName,
            encryptedClicks: FHE.fromExternal(encryptedClicks, inputProof),
            publicImpressions: publicImpressions,
            publicConversions: publicConversions,
            campaignDescription: campaignDescription,
            campaignCreator: msg.sender,
            campaignTimestamp: block.timestamp,
            decryptedClicks: 0,
            isVerified: false
        });
        
        FHE.allowThis(campaignData[campaignId].encryptedClicks);
        
        FHE.makePubliclyDecryptable(campaignData[campaignId].encryptedClicks);
        
        campaignIds.push(campaignId);
        
        emit CampaignCreated(campaignId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata campaignId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(campaignData[campaignId].campaignName).length > 0, "Campaign data does not exist");
        require(!campaignData[campaignId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(campaignData[campaignId].encryptedClicks);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        campaignData[campaignId].decryptedClicks = decodedValue;
        campaignData[campaignId].isVerified = true;
        
        emit DecryptionVerified(campaignId, decodedValue);
    }
    
    function getEncryptedClicks(string calldata campaignId) external view returns (euint32) {
        require(bytes(campaignData[campaignId].campaignName).length > 0, "Campaign data does not exist");
        return campaignData[campaignId].encryptedClicks;
    }
    
    function getCampaignData(string calldata campaignId) external view returns (
        string memory campaignName,
        uint256 publicImpressions,
        uint256 publicConversions,
        string memory campaignDescription,
        address campaignCreator,
        uint256 campaignTimestamp,
        bool isVerified,
        uint32 decryptedClicks
    ) {
        require(bytes(campaignData[campaignId].campaignName).length > 0, "Campaign data does not exist");
        CampaignData storage data = campaignData[campaignId];
        
        return (
            data.campaignName,
            data.publicImpressions,
            data.publicConversions,
            data.campaignDescription,
            data.campaignCreator,
            data.campaignTimestamp,
            data.isVerified,
            data.decryptedClicks
        );
    }
    
    function getAllCampaignIds() external view returns (string[] memory) {
        return campaignIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}