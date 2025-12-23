import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface MarketingData {
  id: number;
  name: string;
  campaignId: string;
  clicks: string;
  conversions: string;
  timestamp: number;
  creator: string;
  publicValue1: number;
  publicValue2: number;
  isVerified?: boolean;
  decryptedValue?: number;
  encryptedValueHandle?: string;
}

interface Analytics {
  conversionRate: number;
  engagementScore: number;
  roi: number;
  privacyScore: number;
  audienceSize: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<MarketingData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingCampaign, setCreatingCampaign] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newCampaignData, setNewCampaignData] = useState({ name: "", clicks: "", conversions: "" });
  const [selectedCampaign, setSelectedCampaign] = useState<MarketingData | null>(null);
  const [decryptedData, setDecryptedData] = useState<{ conversions: number | null; clicks: number | null }>({ conversions: null, clicks: null });
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [history, setHistory] = useState<{action: string, timestamp: number, details: string}[]>([]);
  const [activeTab, setActiveTab] = useState("dashboard");

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
        addHistory("FHEVM Initialized", "FHE encryption system ready");
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setCampaigns([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const campaignsList: MarketingData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          campaignsList.push({
            id: parseInt(businessId.replace('campaign-', '')) || Date.now(),
            name: businessData.name,
            campaignId: businessId,
            clicks: businessId,
            conversions: businessId,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setCampaigns(campaignsList);
      addHistory("Data Loaded", `Loaded ${campaignsList.length} campaigns`);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setCampaigns([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const addHistory = (action: string, details: string) => {
    setHistory(prev => [{
      action,
      timestamp: Date.now(),
      details
    }, ...prev.slice(0, 9)]);
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create campaigns" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createCampaign = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingCampaign(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating campaign with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const conversionValue = parseInt(newCampaignData.conversions) || 0;
      const businessId = `campaign-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, conversionValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newCampaignData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newCampaignData.clicks) || 0,
        0,
        "Marketing Campaign"
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Campaign created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewCampaignData({ name: "", clicks: "", conversions: "" });
      addHistory("Campaign Created", newCampaignData.name);
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingCampaign(false); 
    }
  };

  const handleDecryptClick = async (campaignId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(campaignId);
  };

  const decryptData = async (campaignId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(campaignId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        addHistory("Data Verified", `Campaign: ${campaignId}`);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(campaignId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(campaignId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addHistory("Decryption Verified", `Value: ${clearValue}`);
      
      setTransactionStatus({ visible: true, status: "success", message: "Data verified!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const analyzeCampaign = (campaign: MarketingData, decryptedConversions: number | null, decryptedClicks: number | null): Analytics => {
    const conversions = campaign.isVerified ? (campaign.decryptedValue || 0) : (decryptedConversions || campaign.publicValue1 || 5);
    const clicks = campaign.publicValue1 || 5;
    
    const conversionRate = clicks > 0 ? Math.min(100, Math.round((conversions / clicks) * 100)) : 0;
    const engagementScore = Math.min(100, Math.round((clicks * 0.6 + conversions * 0.4) * 2));
    const roi = Math.min(500, Math.round(conversions * 50 + clicks * 2));
    const privacyScore = campaign.isVerified ? 100 : 40;
    const audienceSize = Math.round(clicks * 1.5 + conversions * 3);

    return {
      conversionRate,
      engagementScore,
      roi,
      privacyScore,
      audienceSize
    };
  };

  const renderDashboard = () => {
    const totalCampaigns = campaigns.length;
    const verifiedCampaigns = campaigns.filter(m => m.isVerified).length;
    const avgClicks = campaigns.length > 0 
      ? campaigns.reduce((sum, m) => sum + m.publicValue1, 0) / campaigns.length 
      : 0;
    
    const recentCampaigns = campaigns.filter(m => 
      Date.now()/1000 - m.timestamp < 60 * 60 * 24 * 7
    ).length;

    return (
      <div className="dashboard-panels">
        <div className="panel metal-panel">
          <h3>Total Campaigns</h3>
          <div className="stat-value">{totalCampaigns}</div>
          <div className="stat-trend">+{recentCampaigns} this week</div>
        </div>
        
        <div className="panel metal-panel">
          <h3>FHE Protected</h3>
          <div className="stat-value">{verifiedCampaigns}/{totalCampaigns}</div>
          <div className="stat-trend">Encrypted Data</div>
        </div>
        
        <div className="panel metal-panel">
          <h3>Avg Clicks</h3>
          <div className="stat-value">{avgClicks.toFixed(0)}</div>
          <div className="stat-trend">Per Campaign</div>
        </div>
      </div>
    );
  };

  const renderAnalyticsChart = (campaign: MarketingData, decryptedConversions: number | null, decryptedClicks: number | null) => {
    const analysis = analyzeCampaign(campaign, decryptedConversions, decryptedClicks);
    
    return (
      <div className="analytics-chart">
        <div className="chart-row">
          <div className="chart-label">Conversion Rate</div>
          <div className="chart-bar">
            <div 
              className="bar-fill" 
              style={{ width: `${analysis.conversionRate}%` }}
            >
              <span className="bar-value">{analysis.conversionRate}%</span>
            </div>
          </div>
        </div>
        <div className="chart-row">
          <div className="chart-label">Engagement Score</div>
          <div className="chart-bar">
            <div 
              className="bar-fill" 
              style={{ width: `${analysis.engagementScore}%` }}
            >
              <span className="bar-value">{analysis.engagementScore}</span>
            </div>
          </div>
        </div>
        <div className="chart-row">
          <div className="chart-label">ROI Score</div>
          <div className="chart-bar">
            <div 
              className="bar-fill" 
              style={{ width: `${Math.min(100, analysis.roi/5)}%` }}
            >
              <span className="bar-value">{analysis.roi}</span>
            </div>
          </div>
        </div>
        <div className="chart-row">
          <div className="chart-label">Privacy Score</div>
          <div className="chart-bar">
            <div 
              className="bar-fill privacy" 
              style={{ width: `${analysis.privacyScore}%` }}
            >
              <span className="bar-value">{analysis.privacyScore}</span>
            </div>
          </div>
        </div>
        <div className="chart-row">
          <div className="chart-label">Audience Size</div>
          <div className="chart-bar">
            <div 
              className="bar-fill growth" 
              style={{ width: `${Math.min(100, analysis.audienceSize/10)}%` }}
            >
              <span className="bar-value">{analysis.audienceSize}</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderFHEFlow = () => {
    return (
      <div className="fhe-flow">
        <div className="flow-step">
          <div className="step-icon">1</div>
          <div className="step-content">
            <h4>Data Encryption</h4>
            <p>Conversion data encrypted with FHE 🔐</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">2</div>
          <div className="step-content">
            <h4>On-chain Storage</h4>
            <p>Encrypted data stored on-chain</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">3</div>
          <div className="step-content">
            <h4>Offline Decryption</h4>
            <p>Client performs offline decryption</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">4</div>
          <div className="step-content">
            <h4>On-chain Verification</h4>
            <p>Submit proof to contract for verification</p>
          </div>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading PulseScribe Ads...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>PulseScribe Ads</h1>
          <div className="subtitle">Silent Marketing Scribe</div>
        </div>
        
        <nav className="main-nav">
          <button 
            className={`nav-btn ${activeTab === "dashboard" ? "active" : ""}`}
            onClick={() => setActiveTab("dashboard")}
          >
            Dashboard
          </button>
          <button 
            className={`nav-btn ${activeTab === "campaigns" ? "active" : ""}`}
            onClick={() => setActiveTab("campaigns")}
          >
            Campaigns
          </button>
          <button 
            className={`nav-btn ${activeTab === "analytics" ? "active" : ""}`}
            onClick={() => setActiveTab("analytics")}
          >
            Analytics
          </button>
          <button 
            className={`nav-btn ${activeTab === "history" ? "active" : ""}`}
            onClick={() => setActiveTab("history")}
          >
            History
          </button>
        </nav>
        
        <div className="header-actions">
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
          >
            + New Campaign
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to initialize FHE SDK
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Connection Required</h3>
              <p>To perform this action, you need to:</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Your Wallet</h4>
                    <p>Connect your wallet using the button</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE SDK</h4>
                    <p>FHEVM will initialize automatically</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start Interacting</h4>
                    <p>Create campaigns or decrypt data</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <div className="main-content-container">
        {activeTab === "dashboard" && (
          <div className="dashboard-section">
            <h2>Marketing Analytics Dashboard</h2>
            {renderDashboard()}
            
            <div className="panel metal-panel full-width">
              <h3>FHE Privacy Flow</h3>
              {renderFHEFlow()}
              {!isConnected && (
                <div className="fhe-requirements">
                  <div className="requirement-item">
                    <span className="requirement-icon">⚠️</span>
                    <span className="requirement-text">Wallet connection required for encryption/decryption</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        
        {activeTab === "campaigns" && (
          <div className="campaigns-section">
            <div className="section-header">
              <h2>Marketing Campaigns</h2>
              <div className="header-actions">
                <button 
                  onClick={loadData} 
                  className="refresh-btn" 
                  disabled={isRefreshing}
                >
                  {isRefreshing ? "Refreshing..." : "Refresh"}
                </button>
              </div>
            </div>
            
            {!isConnected && (
              <div className="view-only-notice">
                <div className="notice-icon">👀</div>
                <div className="notice-content">
                  <h4>View Only Mode</h4>
                  <p>Connect wallet to enable:</p>
                  <ul>
                    <li>• Creating campaigns with FHE encryption</li>
                    <li>• Decrypting and verifying on-chain data</li>
                    <li>• Full interactive analysis</li>
                  </ul>
                </div>
              </div>
            )}
            
            <div className="campaigns-list">
              {campaigns.length === 0 ? (
                <div className="no-campaigns">
                  <p>No campaigns found</p>
                  <button 
                    className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                    onClick={handleCreateClick}
                    title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
                  >
                    {!isConnected ? "Connect Wallet to Create" : "Create First Campaign"}
                  </button>
                </div>
              ) : campaigns.map((campaign, index) => (
                <div 
                  className={`campaign-item ${selectedCampaign?.id === campaign.id ? "selected" : ""} ${campaign.isVerified ? "verified" : ""}`} 
                  key={index}
                  onClick={() => setSelectedCampaign(campaign)}
                >
                  <div className="campaign-title">{campaign.name}</div>
                  <div className="campaign-meta">
                    <span>Clicks: {campaign.publicValue1}</span>
                    <span>Created: {new Date(campaign.timestamp * 1000).toLocaleDateString()}</span>
                  </div>
                  <div className="campaign-status">
                    Status: {campaign.isVerified ? "✅ Verified" : "🔓 Ready for Verification"}
                    {campaign.isVerified && campaign.decryptedValue && (
                      <span className="verified-amount">Conversions: {campaign.decryptedValue}</span>
                    )}
                  </div>
                  <div className="campaign-creator">Creator: {campaign.creator.substring(0, 6)}...{campaign.creator.substring(38)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        
        {activeTab === "analytics" && (
          <div className="analytics-section">
            <h2>Campaign Analytics</h2>
            <div className="analytics-grid">
              {campaigns.map((campaign, index) => (
                <div className="analytics-card metal-panel" key={index}>
                  <h3>{campaign.name}</h3>
                  {renderAnalyticsChart(campaign, null, null)}
                  <button 
                    className="view-details-btn"
                    onClick={() => setSelectedCampaign(campaign)}
                  >
                    View Details
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        
        {activeTab === "history" && (
          <div className="history-section">
            <h2>Operation History</h2>
            <div className="history-list">
              {history.length === 0 ? (
                <div className="no-history">
                  <p>No operations recorded</p>
                </div>
              ) : history.map((item, index) => (
                <div className="history-item metal-panel" key={index}>
                  <div className="history-action">{item.action}</div>
                  <div className="history-details">{item.details}</div>
                  <div className="history-time">{new Date(item.timestamp).toLocaleTimeString()}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      
      {showCreateModal && (
        <ModalCreateCampaign 
          onSubmit={createCampaign} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingCampaign} 
          campaignData={newCampaignData} 
          setCampaignData={setNewCampaignData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedCampaign && (
        <CampaignDetailModal 
          campaign={selectedCampaign} 
          onClose={() => { 
            setSelectedCampaign(null); 
            setDecryptedData({ conversions: null, clicks: null }); 
          }} 
          decryptedData={decryptedData} 
          setDecryptedData={setDecryptedData} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedCampaign.campaignId)}
          renderAnalyticsChart={renderAnalyticsChart}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateCampaign: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  campaignData: any;
  setCampaignData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, campaignData, setCampaignData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === 'conversions') {
      const intValue = value.replace(/[^\d]/g, '');
      setCampaignData({ ...campaignData, [name]: intValue });
    } else {
      setCampaignData({ ...campaignData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-campaign-modal">
        <div className="modal-header">
          <h2>New Marketing Campaign</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Conversion data encrypted with FHE 🔐 (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Campaign Name *</label>
            <input 
              type="text" 
              name="name" 
              value={campaignData.name} 
              onChange={handleChange} 
              placeholder="Enter campaign name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Conversions (Integer only) *</label>
            <input 
              type="number" 
              name="conversions" 
              value={campaignData.conversions} 
              onChange={handleChange} 
              placeholder="Enter conversions..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted Integer</div>
          </div>
          
          <div className="form-group">
            <label>Clicks *</label>
            <input 
              type="number" 
              min="1" 
              name="clicks" 
              value={campaignData.clicks} 
              onChange={handleChange} 
              placeholder="Enter clicks..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !campaignData.name || !campaignData.conversions || !campaignData.clicks} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Encrypting..." : "Create Campaign"}
          </button>
        </div>
      </div>
    </div>
  );
};

const CampaignDetailModal: React.FC<{
  campaign: MarketingData;
  onClose: () => void;
  decryptedData: { conversions: number | null; clicks: number | null };
  setDecryptedData: (value: { conversions: number | null; clicks: number | null }) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  renderAnalyticsChart: (campaign: MarketingData, decryptedConversions: number | null, decryptedClicks: number | null) => JSX.Element;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ campaign, onClose, decryptedData, setDecryptedData, isDecrypting, decryptData, renderAnalyticsChart, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    if (decryptedData.conversions !== null) { 
      setDecryptedData({ conversions: null, clicks: null }); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedData({ conversions: decrypted, clicks: decrypted });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="campaign-detail-modal">
        <div className="modal-header">
          <h2>Campaign Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="campaign-info">
            <div className="info-item">
              <span>Campaign Name:</span>
              <strong>{campaign.name}</strong>
            </div>
            <div className="info-item">
              <span>Creator:</span>
              <strong>{campaign.creator.substring(0, 6)}...{campaign.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Date Created:</span>
              <strong>{new Date(campaign.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Public Clicks:</span>
              <strong>{campaign.publicValue1}</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Conversion Data</h3>
            
            <div className="data-row">
              <div className="data-label">Conversions:</div>
              <div className="data-value">
                {campaign.isVerified && campaign.decryptedValue ? 
                  `${campaign.decryptedValue} (On-chain Verified)` : 
                  decryptedData.conversions !== null ? 
                  `${decryptedData.conversions} (Locally Decrypted)` : 
                  "🔒 FHE Encrypted Integer"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing..."
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(campaign.isVerified || decryptedData.conversions !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : campaign.isVerified ? (
                    "✅ Verified"
                  ) : decryptedData.conversions !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify Decryption"
                  )}
                </button>
              )}
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE 🔐 Self-Relaying Decryption</strong>
                <p>Data is encrypted on-chain. Click to perform offline decryption and on-chain verification.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Wallet connection required</p>
                )}
              </div>
            </div>
          </div>
          
          {(campaign.isVerified || decryptedData.conversions !== null) && (
            <div className="analysis-section">
              <h3>Campaign Analytics</h3>
              {renderAnalyticsChart(
                campaign, 
                campaign.isVerified ? campaign.decryptedValue || null : decryptedData.conversions, 
                null
              )}
              
              <div className="decrypted-values">
                <div className="value-item">
                  <span>Conversions:</span>
                  <strong>
                    {campaign.isVerified ? 
                      `${campaign.decryptedValue} (On-chain Verified)` : 
                      `${decryptedData.conversions} (Local Decryption)`
                    }
                  </strong>
                  <span className={`data-badge ${campaign.isVerified ? 'verified' : 'local'}`}>
                    {campaign.isVerified ? 'On-chain Verified' : 'Local Decryption'}
                  </span>
                </div>
                <div className="value-item">
                  <span>Clicks:</span>
                  <strong>{campaign.publicValue1}</strong>
                  <span className="data-badge public">Public Data</span>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!campaign.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;