import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, FlatList,
  SafeAreaView, StyleSheet, StatusBar, Modal, Animated,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import chatService from '../../services/chatService';
import mediaService from '../../services/mediaService';
import { useAuthStore } from '../../store/useAuthStore';

// Chat Components
import AudioBubble from '../../components/chat/AudioBubble';
import MediaBubble from '../../components/chat/MediaBubble';
import ViewOnceBubble from '../../components/chat/ViewOnceBubble';
import MediaPreviewModal from '../../components/chat/MediaPreviewModal';
import MediaViewerModal from '../../components/chat/MediaViewerModal';
import AudioRecorderBar from '../../components/chat/AudioRecorderBar';
import CallEventBubble from '../../components/chat/CallEventBubble';
import client from '../../api/client';
import callService from '../../services/callService';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

const STARTER_SUGGESTIONS = [
  'Hey! What time are you reaching the station?',
  'Want to meet near the main ticket barriers?',
  "Looks like we're taking the same route!",
];

export default function ChatScreen({ route, navigation }) {
  const {
    conversationId: routeConvId,
    connectionId,
    matchId,
    buddyId,
    buddyHandle = 'Metro Buddy',
    buddyAvatar = '🧑‍🤝‍🧑',
    departureStation,
    destinationStation,
  } = route.params || {};

  const currentUserId = useAuthStore((s) => s.user?.id);
  const currentUserHandle = useAuthStore((s) => s.user?.anonymousHandle || 'Commuter');
  const { width: screenWidth } = useWindowDimensions();
  const isTablet = screenWidth >= 600;
  const contentMaxWidth = isTablet ? 600 : '100%';

  const [conversationId, setConversationId] = useState(routeConvId || null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [buddyTyping, setBuddyTyping] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [failedMessages, setFailedMessages] = useState({});

  // Modals for Media
  const [previewAsset, setPreviewAsset] = useState(null); // { uri, type, duration, fileName, mimeType }
  const [viewerData, setViewerData] = useState(null);     // { url, type, isViewOnce, message }

  const flatListRef = useRef(null);
  const typingTimerRef = useRef(null);
  const typingIndicatorAnim = useRef(new Animated.Value(0)).current;

  // ─── 1. Resolve / Initialize Conversation ───
  useEffect(() => {
    let isMounted = true;

    async function initChat() {
      try {
        let activeConvId = routeConvId;

        if (!activeConvId && (connectionId || matchId)) {
          const targetId = connectionId || matchId;
          const conv = await chatService.getOrCreateConversation(targetId);
          activeConvId = conv.id;
          if (isMounted) setConversationId(conv.id);
        }

        if (activeConvId) {
          const initialMsgs = await chatService.getMessages(activeConvId, { limit: 50 });
          if (isMounted) {
            setMessages(initialMsgs);
            chatService.markAsRead(activeConvId);
          }
        }
      } catch (err) {
        console.warn('⚠️ [Chat] Initialization warning:', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    initChat();

    return () => {
      isMounted = false;
    };
  }, [routeConvId, connectionId, matchId]);

  // ─── 2. Real-Time Socket.IO Subscriptions ───
  useEffect(() => {
    if (!conversationId) return;

    chatService.joinConversation(conversationId);

    // Subscribe to new incoming messages
    const unsubMessages = chatService.subscribeToMessages(conversationId, (newMsg) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });

      if (newMsg.senderId !== currentUserId) {
        chatService.markAsRead(conversationId);
      }
    });

    // Subscribe to typing indicator
    const unsubTyping = chatService.subscribeToTyping(conversationId, (data) => {
      if (data.userId !== currentUserId) {
        setBuddyTyping(data.isTyping);
      }
    });

    // Subscribe to view-once consumption event
    const unsubViewOnce = chatService.subscribeToViewOnceConsumed(conversationId, (data) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === data.messageId
            ? { ...m, viewOnceConsumedAt: data.consumedAt, viewOnceConsumedBy: data.consumedBy }
            : m
        )
      );
    });

    // Subscribe to connection ended
    const unsubEnded = chatService.subscribeToConversationEnded(conversationId, () => {
      setIsEnded(true);
      Alert.alert('Connection Ended', 'This Metro Buddy commute connection has ended.');
    });

    return () => {
      chatService.leaveConversation(conversationId);
      unsubMessages();
      unsubTyping();
      unsubViewOnce();
      unsubEnded();
    };
  }, [conversationId, currentUserId]);

  // ─── 3. Auto-scroll on new message ───
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  // ─── 4. Typing Indicator Animation ───
  useEffect(() => {
    if (buddyTyping) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(typingIndicatorAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
          Animated.timing(typingIndicatorAnim, { toValue: 0.3, duration: 400, useNativeDriver: true }),
        ])
      ).start();
    } else {
      typingIndicatorAnim.setValue(0);
    }
  }, [buddyTyping, typingIndicatorAnim]);

  // ─── 5. Handle Input Change & Typing Broadcast ───
  const handleInputChange = (text) => {
    setInputText(text);

    if (conversationId && !isEnded) {
      if (!isTyping && text.length > 0) {
        setIsTyping(true);
        chatService.sendTyping(conversationId, true, currentUserHandle);
      }

      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        setIsTyping(false);
        chatService.sendTyping(conversationId, false, currentUserHandle);
      }, 2000);
    }
  };

  // ─── 6. Send Text Message ───
  const handleSendMessage = async (textToSend = null) => {
    const content = (textToSend || inputText).trim();
    if (!content || isEnded) return;

    if (!conversationId) {
      Alert.alert('Error', 'Conversation is initializing. Please try again.');
      return;
    }

    if (!textToSend) setInputText('');
    setSending(true);

    const tempId = 'temp_' + Date.now();
    const optimisticMsg = {
      id: tempId,
      conversationId,
      senderId: currentUserId,
      content,
      messageType: 'text',
      status: 'sending',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const savedMsg = await chatService.sendMessage(conversationId, content);
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...savedMsg, status: 'sent' } : m))
      );
    } catch (err) {
      console.error('❌ [Chat] Send error:', err.message);
      setFailedMessages((prev) => ({ ...prev, [tempId]: content }));
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' } : m))
      );
    } finally {
      setSending(false);
    }
  };

  // ─── 7. Voice Recording Handlers ───
  const handleStartRecording = async () => {
    if (isEnded) return;
    const started = await mediaService.startRecording();
    if (started) {
      setIsRecording(true);
    }
  };

  const handleSendRecording = async (audioData) => {
    setIsRecording(false);
    if (!audioData || !conversationId) return;

    const tempId = 'temp_audio_' + Date.now();
    const optimisticMsg = {
      id: tempId,
      conversationId,
      senderId: currentUserId,
      messageType: 'voice',
      duration: audioData.duration,
      content: `🎤 Voice Note (${audioData.duration}s)`,
      status: 'sending',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const savedMsg = await chatService.sendMediaMessage(conversationId, {
        fileUri: audioData.uri,
        fileName: audioData.fileName,
        mimeType: audioData.mimeType,
        messageType: 'voice',
        duration: audioData.duration,
      });

      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...savedMsg, status: 'sent' } : m))
      );
    } catch (err) {
      console.error('❌ [Chat] Audio upload error:', err.message);
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' } : m))
      );
      Alert.alert('Upload Failed', 'Failed to upload voice note. Please try again.');
    }
  };

  // ─── 8. Photo & Video Picking ───
  const handleTakePhoto = async () => {
    setShowAttachMenu(false);
    const asset = await mediaService.takePhoto();
    if (asset) setPreviewAsset(asset);
  };

  const handlePickPhoto = async () => {
    setShowAttachMenu(false);
    const asset = await mediaService.pickPhoto();
    if (asset) setPreviewAsset(asset);
  };

  const handlePickVideo = async () => {
    setShowAttachMenu(false);
    const asset = await mediaService.pickVideo();
    if (asset) setPreviewAsset(asset);
  };

  // ─── 9. Confirm Send Media from Preview Modal ───
  const handleConfirmSendMedia = async ({ isViewOnce }) => {
    if (!previewAsset || !conversationId) return;

    const isVideo = previewAsset.type === 'video';
    let messageType = isVideo ? 'video' : 'image';
    if (isViewOnce) {
      messageType = isVideo ? 'view_once_video' : 'view_once_image';
    }

    setIsUploading(true);

    const tempId = 'temp_media_' + Date.now();
    const optimisticMsg = {
      id: tempId,
      conversationId,
      senderId: currentUserId,
      messageType,
      duration: previewAsset.duration || null,
      content: isViewOnce ? '🔒 View Once' : isVideo ? '🎬 Video' : '📷 Photo',
      status: 'sending',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const savedMsg = await chatService.sendMediaMessage(conversationId, {
        fileUri: previewAsset.uri,
        fileName: previewAsset.fileName,
        mimeType: previewAsset.mimeType,
        messageType,
        duration: previewAsset.duration || null,
      });

      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...savedMsg, status: 'sent' } : m))
      );

      setPreviewAsset(null);
    } catch (err) {
      console.error('❌ [Chat] Media upload error:', err.message);
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' } : m))
      );
      Alert.alert('Upload Failed', 'Failed to upload media. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  // ─── 10. Open View-Once Media ───
  const handleOpenViewOnce = async (msg) => {
    try {
      const data = await chatService.consumeViewOnceMedia(conversationId, msg.id);
      if (data?.signedUrl) {
        // Mark locally as consumed
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id ? { ...m, viewOnceConsumedAt: new Date().toISOString() } : m
          )
        );

        setViewerData({
          url: data.signedUrl,
          type: msg.messageType.includes('video') ? 'video' : 'image',
          isViewOnce: true,
          message: msg,
        });
      }
    } catch (err) {
      Alert.alert('Expired', err.response?.data?.error || 'This view-once media has already expired.');
    }
  };

  // ─── 11. Open Normal Media Viewer ───
  const handleOpenNormalMedia = ({ url, type, message }) => {
    setViewerData({
      url,
      type,
      isViewOnce: false,
      message,
    });
  };

  // ─── 12. Safety Actions (Report / Block / End) ───
  const handleEndConnection = () => {
    setShowMenu(false);
    Alert.alert(
      'End Connection',
      `Are you sure you want to end your Metro Buddy connection with ${buddyHandle}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End Connection',
          style: 'destructive',
          onPress: async () => {
            try {
              if (conversationId) {
                await chatService.endConversation(conversationId);
              }
              setIsEnded(true);
              Alert.alert('Connection Ended', 'You can no longer send messages.');
            } catch (err) {
              Alert.alert('Error', 'Failed to end connection');
            }
          },
        },
      ]
    );
  };

  const handleBlockUser = () => {
    setShowMenu(false);
    Alert.alert(
      'Block Commuter',
      `Block ${buddyHandle}? They will no longer be able to match with you or message you.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              if (conversationId) {
                await chatService.blockBuddy(conversationId);
              }
              setIsEnded(true);
              Alert.alert('Blocked', `${buddyHandle} has been blocked.`);
              navigation.goBack();
            } catch (err) {
              Alert.alert('Error', 'Failed to block user');
            }
          },
        },
      ]
    );
  };

  const handleReportUser = () => {
    setShowMenu(false);
    Alert.alert(
      'Report Commuter',
      'Thank you for keeping Metro Buddy safe. Our safety team has been notified and will review this account.',
      [{ text: 'OK' }]
    );
  };

  const handleStartCall = async (callType = 'VOICE') => {
    if (!buddyId) {
      Alert.alert('Call Unavailable', "Calling isn't available for this connection.");
      return;
    }

    try {
      const res = await client.get(`/calls/eligibility/${buddyId}?connectionId=${connectionId || ''}`);
      if (!res.data.eligible) {
        Alert.alert('Call Unavailable', res.data.reason || "Calling isn't available for this connection.");
        return;
      }

      await callService.initiateCall({
        receiverId: buddyId,
        connectionId,
        type: callType,
        peerHandle: buddyHandle,
        peerAvatar: buddyAvatar,
      });
    } catch (err) {
      console.warn('⚠️ [ChatScreen] Call initiate error:', err.message);
      Alert.alert('Call Unavailable', "Calling isn't available for this connection.");
    }
  };

  // ─── 13. Render Message Item ───
  const renderMessage = ({ item, index }) => {
    if (item.messageType === 'call_event') {
      return (
        <CallEventBubble
          message={item}
          onCallBack={(type) => handleStartCall(type)}
        />
      );
    }

    const isMine = item.senderId === currentUserId;
    const isFailed = item.status === 'failed';
    const isSending = item.status === 'sending';

    const prevMsg = index > 0 ? messages[index - 1] : null;
    const showSender = !isMine && (!prevMsg || prevMsg.senderId !== item.senderId);

    const timeStr = item.createdAt
      ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';

    const isVoice = item.messageType === 'voice';
    const isMedia = item.messageType === 'image' || item.messageType === 'video';
    const isViewOnce = item.messageType === 'view_once_image' || item.messageType === 'view_once_video';

    return (
      <View style={[styles.bubbleWrapper, isMine ? styles.bubbleRight : styles.bubbleLeft]}>
        {showSender && <Text style={styles.senderHandle}>{buddyHandle}</Text>}

        <View style={[styles.bubble, isMine ? styles.myBubble : styles.theirBubble]}>
          {isVoice ? (
            <AudioBubble message={item} isMine={isMine} />
          ) : isMedia ? (
            <MediaBubble message={item} isMine={isMine} onPressMedia={handleOpenNormalMedia} />
          ) : isViewOnce ? (
            <ViewOnceBubble message={item} isMine={isMine} onOpenViewOnce={handleOpenViewOnce} />
          ) : (
            <Text style={[styles.messageText, isMine ? styles.myMessageText : styles.theirMessageText]}>
              {item.content}
            </Text>
          )}

          <View style={styles.bubbleFooter}>
            <Text style={[styles.timestamp, isMine ? styles.myTimestamp : styles.theirTimestamp]}>
              {timeStr}
            </Text>
            {isMine && (
              <Text style={styles.statusCheck}>
                {isSending ? '🕒' : isFailed ? '⚠️' : '✓'}
              </Text>
            )}
          </View>
        </View>

        {isFailed && (
          <TouchableOpacity onPress={() => handleSendMessage(item.content)} style={styles.retryBtn}>
            <Text style={styles.retryText}>Failed. Tap to retry</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />

      {/* ─── Header ─── */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerProfile}
          onPress={() => buddyId && navigation.navigate('CommuterProfile', { commuterUserId: buddyId, connectionId })}
          activeOpacity={buddyId ? 0.7 : 1}
          accessibilityLabel="View commuter profile"
        >
          <View style={styles.avatarBox}>
            <Text style={styles.avatarEmoji}>{buddyAvatar}</Text>
          </View>
          <View style={styles.headerTextCol}>
            <Text style={styles.headerName} numberOfLines={1}>{buddyHandle}</Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {departureStation && destinationStation
                ? `${departureStation} → ${destinationStation}`
                : 'Tap to view profile'}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.journeyHeaderBtn}
          onPress={() =>
            navigation.navigate('JourneyDetails', {
              connectionId,
              conversationId,
            })
          }
        >
          <Text style={styles.journeyHeaderBtnText}>🚇 Journey</Text>
        </TouchableOpacity>

        {/* Call Buttons */}
        <TouchableOpacity
          style={styles.headerCallBtn}
          onPress={() => handleStartCall('VOICE')}
          accessibilityLabel="Voice Call"
        >
          <Text style={styles.headerCallIcon}>📞</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerCallBtn}
          onPress={() => handleStartCall('VIDEO')}
          accessibilityLabel="Video Call"
        >
          <Text style={styles.headerCallIcon}>📹</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuBtn} onPress={() => setShowMenu(true)}>
          <Text style={styles.menuBtnText}>⋯</Text>
        </TouchableOpacity>
      </View>

      {/* ─── Main Chat Area ─── */}
      <KeyboardAvoidingView
        style={styles.chatArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={TEAL} />
            <Text style={styles.loadingText}>Opening secure chat...</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={[styles.messageList, isTablet && { alignSelf: 'center', width: '100%', maxWidth: contentMaxWidth }]}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconCircle}>
                  <Text style={styles.emptyIcon}>👋</Text>
                </View>
                <Text style={styles.emptyTitle}>You're Metro Buddies!</Text>
                <Text style={styles.emptySubtitle}>
                  Say hello, send voice notes, and coordinate where to meet for your Delhi Metro commute.
                </Text>

                <View style={styles.suggestionsContainer}>
                  <Text style={styles.suggestionsLabel}>SUGGESTED MESSAGES</Text>
                  {STARTER_SUGGESTIONS.map((sug, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={styles.suggestionChip}
                      onPress={() => handleSendMessage(sug)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.suggestionText}>{sug}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            }
          />
        )}

        {/* Typing Indicator */}
        {buddyTyping && (
          <View style={styles.typingRow}>
            <Animated.View style={[styles.typingDot, { opacity: typingIndicatorAnim }]} />
            <Text style={styles.typingText}>{buddyHandle} is typing...</Text>
          </View>
        )}

        {/* ─── Audio Recording Bar or Message Composer ─── */}
        {isEnded ? (
          <View style={styles.endedBanner}>
            <Text style={styles.endedBannerText}>
              🔒 Your Metro Buddy connection has ended. Messages are read-only.
            </Text>
          </View>
        ) : isRecording ? (
          <AudioRecorderBar
            onSendRecording={handleSendRecording}
            onCancelRecording={() => setIsRecording(false)}
          />
        ) : (
          <View style={[styles.composerBar, isTablet && { alignSelf: 'center', width: '100%', maxWidth: contentMaxWidth }]}>
            {/* Media Attachment '+' Button */}
            <TouchableOpacity
              style={styles.plusBtn}
              onPress={() => setShowAttachMenu(true)}
              activeOpacity={0.75}
            >
              <Text style={styles.plusBtnText}>＋</Text>
            </TouchableOpacity>

            <TextInput
              style={styles.input}
              placeholder="Type a message..."
              placeholderTextColor="#94a3b8"
              value={inputText}
              onChangeText={handleInputChange}
              multiline
              maxLength={1000}
            />

            {/* Dynamic Send / Mic Toggle */}
            {inputText.trim().length > 0 ? (
              <TouchableOpacity
                style={[styles.sendBtn, sending && styles.sendBtnDisabled]}
                onPress={() => handleSendMessage()}
                disabled={sending}
                activeOpacity={0.8}
              >
                <Text style={styles.sendBtnText}>Send</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.micBtn}
                onPress={handleStartRecording}
                activeOpacity={0.8}
              >
                <Text style={styles.micBtnIcon}>🎙️</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </KeyboardAvoidingView>

      {/* ─── Media Attachment Bottom Sheet ─── */}
      <Modal visible={showAttachMenu} transparent animationType="fade" onRequestClose={() => setShowAttachMenu(false)}>
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setShowAttachMenu(false)}>
          <View style={styles.attachCard}>
            <Text style={styles.attachTitle}>Share with Metro Buddy</Text>

            <View style={styles.attachOptionsGrid}>
              <TouchableOpacity style={styles.attachOption} onPress={handleTakePhoto} activeOpacity={0.8}>
                <View style={[styles.attachIconCircle, { backgroundColor: '#eff6ff' }]}>
                  <Text style={styles.attachEmoji}>📷</Text>
                </View>
                <Text style={styles.attachLabel}>Camera</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.attachOption} onPress={handlePickPhoto} activeOpacity={0.8}>
                <View style={[styles.attachIconCircle, { backgroundColor: '#fdf2f8' }]}>
                  <Text style={styles.attachEmoji}>🖼️</Text>
                </View>
                <Text style={styles.attachLabel}>Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.attachOption} onPress={handlePickVideo} activeOpacity={0.8}>
                <View style={[styles.attachIconCircle, { backgroundColor: '#f0fdf4' }]}>
                  <Text style={styles.attachEmoji}>🎬</Text>
                </View>
                <Text style={styles.attachLabel}>Video</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.cancelMenuItem} onPress={() => setShowAttachMenu(false)}>
              <Text style={styles.cancelMenuText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ─── Media Preview Modal (Before Send) ─── */}
      <MediaPreviewModal
        visible={!!previewAsset}
        mediaAsset={previewAsset}
        isUploading={isUploading}
        onSend={handleConfirmSendMedia}
        onCancel={() => setPreviewAsset(null)}
      />

      {/* ─── Full-Screen Media Viewer Modal (Normal & View-Once) ─── */}
      <MediaViewerModal
        visible={!!viewerData}
        mediaData={viewerData}
        onClose={() => setViewerData(null)}
      />

      {/* ─── Safety & Options Menu Modal ─── */}
      <Modal visible={showMenu} transparent animationType="fade" onRequestClose={() => setShowMenu(false)}>
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setShowMenu(false)}>
          <View style={styles.modalMenuCard}>
            <Text style={styles.modalMenuTitle}>Chat Options</Text>

            <TouchableOpacity style={styles.menuItem} onPress={handleReportUser}>
              <Text style={styles.menuItemIcon}>🚩</Text>
              <Text style={styles.menuItemText}>Report Commuter</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={handleBlockUser}>
              <Text style={styles.menuItemIcon}>🚫</Text>
              <Text style={[styles.menuItemText, { color: '#ef4444' }]}>Block Commuter</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={handleEndConnection}>
              <Text style={styles.menuItemIcon}>🛑</Text>
              <Text style={[styles.menuItemText, { color: '#ef4444' }]}>End Metro Buddy Connection</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelMenuItem} onPress={() => setShowMenu(false)}>
              <Text style={styles.cancelMenuText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  backBtnText: { fontSize: 20, fontWeight: '700', color: DARK },
  headerProfile: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  avatarBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  avatarEmoji: { fontSize: 20 },
  headerTextCol: { flex: 1 },
  headerName: { fontSize: 16, fontWeight: '800', color: DARK },
  journeyHeaderBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#f0fdfa',
    borderWidth: 1,
    borderColor: '#ccfbf1',
    marginRight: 6,
  },
  journeyHeaderBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369a1',
  },
  headerCallBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    marginRight: 6,
  },
  headerCallIcon: {
    fontSize: 15,
  },
  menuBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  menuBtnText: { fontSize: 22, fontWeight: '800', color: '#64748b' },

  chatArea: { flex: 1 },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: '#64748b', fontSize: 14, fontWeight: '600' },

  messageList: { paddingHorizontal: 16, paddingVertical: 16, flexGrow: 1 },

  // Bubble
  bubbleWrapper: { marginBottom: 12, maxWidth: '82%' },
  bubbleRight: { alignSelf: 'flex-end' },
  bubbleLeft: { alignSelf: 'flex-start' },
  senderHandle: { fontSize: 11, fontWeight: '700', color: '#94a3b8', marginBottom: 3, marginLeft: 4 },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  myBubble: {
    backgroundColor: TEAL,
    borderBottomRightRadius: 4,
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  theirBubble: {
    backgroundColor: '#fff',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  messageText: { fontSize: 15, lineHeight: 21 },
  myMessageText: { color: '#fff', fontWeight: '500' },
  theirMessageText: { color: '#1e293b', fontWeight: '500' },
  bubbleFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 4, gap: 4 },
  timestamp: { fontSize: 10 },
  myTimestamp: { color: 'rgba(255,255,255,0.7)' },
  theirTimestamp: { color: '#94a3b8' },
  statusCheck: { fontSize: 10, color: '#fff' },

  retryBtn: { marginTop: 4, alignSelf: 'flex-end' },
  retryText: { fontSize: 11, color: '#ef4444', fontWeight: '700' },

  // Typing
  typingRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 6, gap: 6 },
  typingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: TEAL },
  typingText: { fontSize: 12, color: '#64748b', fontStyle: 'italic' },

  // Empty State
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, paddingHorizontal: 20 },
  emptyIconCircle: { width: 70, height: 70, borderRadius: 35, backgroundColor: LIGHT_TEAL, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyIcon: { fontSize: 32 },
  emptyTitle: { fontSize: 20, fontWeight: '900', color: DARK, marginBottom: 6 },
  emptySubtitle: { fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 18, marginBottom: 24, paddingHorizontal: 20 },
  suggestionsContainer: { width: '100%', gap: 8 },
  suggestionsLabel: { fontSize: 10, fontWeight: '800', color: '#94a3b8', letterSpacing: 0.8, marginBottom: 4, textAlign: 'center' },
  suggestionChip: { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center' },
  suggestionText: { fontSize: 13, fontWeight: '700', color: TEAL },

  // Composer
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 8,
  },
  plusBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  plusBtnText: { fontSize: 20, color: TEAL, fontWeight: '700' },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    backgroundColor: '#f8fafc',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    color: DARK,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sendBtn: {
    backgroundColor: TEAL,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: { backgroundColor: '#cbd5e1' },
  sendBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  micBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0fdfa',
    borderWidth: 1,
    borderColor: '#ccfbf1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  micBtnIcon: { fontSize: 20 },

  endedBanner: { backgroundColor: '#fef2f2', padding: 14, borderTopWidth: 1, borderTopColor: '#fee2e2', alignItems: 'center' },
  endedBannerText: { fontSize: 13, color: '#dc2626', fontWeight: '700', textAlign: 'center' },

  // Attachment Modal
  attachCard: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 16,
  },
  attachTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: DARK,
    textAlign: 'center',
  },
  attachOptionsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
  },
  attachOption: {
    alignItems: 'center',
    gap: 8,
  },
  attachIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  attachEmoji: { fontSize: 26 },
  attachLabel: { fontSize: 12, fontWeight: '700', color: DARK },

  // Safety Modal
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end', padding: 16 },
  modalMenuCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 10 },
  modalMenuTitle: { fontSize: 14, fontWeight: '800', color: '#64748b', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 6 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12 },
  menuItemIcon: { fontSize: 20 },
  menuItemText: { fontSize: 16, fontWeight: '700', color: DARK },
  cancelMenuItem: { marginTop: 8, paddingVertical: 12, alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 12 },
  cancelMenuText: { fontSize: 15, fontWeight: '800', color: '#64748b' },
});
