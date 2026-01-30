/**
 * Digital Human WebRTC Client
 * 数字人 WebRTC 客户端 - 用于建立与 LiveTalking 服务的 WebRTC 连接
 * 
 * 使用方式:
 *   const client = new DigitalHumanWebRTC('https://localhost:8010');
 *   client.onSessionId = (sessionId) => { ... };
 *   client.onVideoStream = (stream) => { videoElement.srcObject = stream; };
 *   client.onAudioStream = (stream) => { audioElement.srcObject = stream; };
 *   client.connect();
 */

class DigitalHumanWebRTC {
  constructor(serviceUrl = 'https://localhost:8010', useStun = true) {
    this.serviceUrl = serviceUrl;
    this.useStun = useStun;
    this.pc = null;
    this.sessionId = null;
    this.connected = false;
    
    // 回调函数
    this.onSessionId = null;        // (sessionId) => {}
    this.onVideoStream = null;      // (stream) => {}
    this.onAudioStream = null;      // (stream) => {}
    this.onConnected = null;        // () => {}
    this.onDisconnected = null;     // () => {}
    this.onError = null;            // (error) => {}
    this.onConnectionStateChange = null;  // (state) => {}
  }

  /**
   * 建立 WebRTC 连接
   */
  async connect() {
    try {
      // 创建 RTCPeerConnection 配置
      const config = {
        sdpSemantics: 'unified-plan'
      };

      if (this.useStun) {
        config.iceServers = [
          { urls: ['stun:stun.l.google.com:19302'] },
          { urls: ['stun:stun.miwifi.com:3478'] }
        ];
      }

      this.pc = new RTCPeerConnection(config);

      // 监听连接状态变化
      this.pc.addEventListener('connectionstatechange', () => {
        console.log('[DigitalHumanWebRTC] Connection state:', this.pc.connectionState);
        
        if (this.onConnectionStateChange) {
          this.onConnectionStateChange(this.pc.connectionState);
        }
        
        if (this.pc.connectionState === 'connected') {
          this.connected = true;
          if (this.onConnected) {
            this.onConnected();
          }
        } else if (this.pc.connectionState === 'failed' || this.pc.connectionState === 'closed') {
          this.connected = false;
          if (this.onDisconnected) {
            this.onDisconnected();
          }
        }
      });

      // 监听音视频轨道
      this.pc.addEventListener('track', (evt) => {
        console.log('[DigitalHumanWebRTC] Received track:', evt.track.kind);
        
        if (evt.track.kind === 'video') {
          if (this.onVideoStream) {
            this.onVideoStream(evt.streams[0]);
          }
        } else if (evt.track.kind === 'audio') {
          if (this.onAudioStream) {
            this.onAudioStream(evt.streams[0]);
          }
        }
      });

      // 添加收发器
      this.pc.addTransceiver('video', { direction: 'recvonly' });
      this.pc.addTransceiver('audio', { direction: 'recvonly' });

      // 创建 offer
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);

      // 等待 ICE gathering 完成
      await this._waitForIceGathering();

      // 发送 offer 到服务器
      const response = await fetch(`${this.serviceUrl}/offer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          sdp: this.pc.localDescription.sdp,
          type: this.pc.localDescription.type
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const answer = await response.json();
      
      // 保存 session ID
      this.sessionId = answer.sessionid;
      console.log('[DigitalHumanWebRTC] Session ID:', this.sessionId);
      
      if (this.onSessionId) {
        this.onSessionId(this.sessionId);
      }

      // 设置远端描述
      await this.pc.setRemoteDescription(answer);

      console.log('[DigitalHumanWebRTC] Connection established');
      
    } catch (error) {
      console.error('[DigitalHumanWebRTC] Connection error:', error);
      if (this.onError) {
        this.onError(error);
      }
      throw error;
    }
  }

  /**
   * 等待 ICE gathering 完成
   */
  _waitForIceGathering() {
    return new Promise((resolve) => {
      if (this.pc.iceGatheringState === 'complete') {
        resolve();
      } else {
        const checkState = () => {
          if (this.pc.iceGatheringState === 'complete') {
            this.pc.removeEventListener('icegatheringstatechange', checkState);
            resolve();
          }
        };
        this.pc.addEventListener('icegatheringstatechange', checkState);
        
        // 超时处理
        setTimeout(() => {
          this.pc.removeEventListener('icegatheringstatechange', checkState);
          resolve();
        }, 5000);
      }
    });
  }

  /**
   * 断开连接
   */
  disconnect() {
    if (this.pc) {
      this.pc.close();
      this.pc = null;
      this.sessionId = null;
      this.connected = false;
      console.log('[DigitalHumanWebRTC] Disconnected');
    }
  }

  /**
   * 获取当前连接状态
   */
  getConnectionState() {
    return this.pc ? this.pc.connectionState : 'closed';
  }

  /**
   * 是否已连接
   */
  isConnected() {
    return this.connected && this.pc && this.pc.connectionState === 'connected';
  }
}

// 导出到全局
window.DigitalHumanWebRTC = DigitalHumanWebRTC;

