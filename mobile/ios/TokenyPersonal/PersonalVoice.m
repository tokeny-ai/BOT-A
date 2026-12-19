#import <React/RCTBridgeModule.h>
#import <AVFoundation/AVFoundation.h>
#import <UIKit/UIKit.h>

@interface PersonalVoice : NSObject <RCTBridgeModule, AVAudioPlayerDelegate>
@end

@implementation PersonalVoice {
  AVAudioRecorder *_recorder;
  AVAudioPlayer *_player;
  NSURL *_file;
  RCTPromiseResolveBlock _playback;
  BOOL _ownsSession;
}

RCT_EXPORT_MODULE(PersonalVoice)
+ (BOOL)requiresMainQueueSetup { return YES; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }

- (instancetype)init {
  if ((self = [super init])) {
    _file = [NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:@"tokeny-utterance.m4a"]];
    [[NSFileManager defaultManager] removeItemAtURL:_file error:nil];
    NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
    [center addObserver:self selector:@selector(interrupted:) name:UIApplicationWillResignActiveNotification object:nil];
    [center addObserver:self selector:@selector(interrupted:) name:AVAudioSessionInterruptionNotification object:nil];
  }
  return self;
}

- (void)dispose:(BOOL)completed {
  [_recorder stop];
  _recorder = nil;
  [_player stop];
  _player = nil;
  [[NSFileManager defaultManager] removeItemAtURL:_file error:nil];
  if (_ownsSession) {
    [AVAudioSession.sharedInstance setActive:NO withOptions:AVAudioSessionSetActiveOptionNotifyOthersOnDeactivation error:nil];
    _ownsSession = NO;
  }
  if (_playback) { _playback(@(completed)); _playback = nil; }
}

- (void)interrupted:(NSNotification *)notice {
  if ([notice.name isEqualToString:AVAudioSessionInterruptionNotification] &&
      [notice.userInfo[AVAudioSessionInterruptionTypeKey] unsignedIntegerValue] != AVAudioSessionInterruptionTypeBegan) return;
  [self dispose:NO];
}

- (BOOL)activate:(NSString *)category {
  [self dispose:NO];
  if (UIApplication.sharedApplication.applicationState != UIApplicationStateActive) return NO;
  AVAudioSession *session = AVAudioSession.sharedInstance;
  _ownsSession = [session setCategory:category error:nil] && [session setActive:YES error:nil];
  return _ownsSession;
}

RCT_EXPORT_METHOD(permission:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  [AVAudioSession.sharedInstance requestRecordPermission:^(BOOL allowed) { resolve(@(allowed)); }];
}

RCT_EXPORT_METHOD(begin:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if ([self activate:AVAudioSessionCategoryRecord]) {
    _recorder = [[AVAudioRecorder alloc] initWithURL:_file settings:@{
      AVFormatIDKey:@(kAudioFormatMPEG4AAC), AVNumberOfChannelsKey:@1,
      AVSampleRateKey:@16000, AVEncoderBitRateKey:@48000
    } error:nil];
    _recorder.meteringEnabled = YES;
    if ([_recorder recordForDuration:48]) { resolve(@YES); return; }
  }
  [self dispose:NO];
  reject(@"MIC",@"麦克风不可用，请检查录音权限。",nil);
}

RCT_EXPORT_METHOD(finish:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  [_recorder stop];
  NSData *data = _recorder ? [NSData dataWithContentsOfURL:_file] : nil;
  [self dispose:NO];
  if (data.length) resolve([data base64EncodedStringWithOptions:0]);
  else reject(@"SHORT",@"录音已中断，请再试一次。",nil);
}

RCT_EXPORT_METHOD(play:(NSString *)encoded resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if ([self activate:AVAudioSessionCategoryPlayback]) {
    NSData *audio = [[NSData alloc] initWithBase64EncodedString:encoded options:0];
    if (audio) _player = [[AVAudioPlayer alloc] initWithData:audio error:nil];
    _player.delegate = self;
    _player.meteringEnabled = YES;
    if ([_player play]) { _playback = [resolve copy]; return; }
  }
  [self dispose:NO];
  reject(@"PLAY",@"音频播放失败。",nil);
}

- (void)audioPlayerDidFinishPlaying:(AVAudioPlayer *)player successfully:(BOOL)flag {
  if (_player == player) [self dispose:flag];
}
- (void)audioPlayerDecodeErrorDidOccur:(AVAudioPlayer *)player error:(NSError *)error {
  if (_player == player) [self dispose:NO];
}

RCT_EXPORT_METHOD(level:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if (!_recorder.recording && !_player.playing) { resolve(@(-1)); return; }
  [_recorder updateMeters];
  [_player updateMeters];
  float db = _recorder ? [_recorder peakPowerForChannel:0] : [_player peakPowerForChannel:0];
  resolve(@(pow(10.0, db / 20.0)));
}
RCT_EXPORT_METHOD(stop:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  [self dispose:NO];
  resolve(@YES);
}
- (void)invalidate {
  [[NSNotificationCenter defaultCenter] removeObserver:self];
  dispatch_async(dispatch_get_main_queue(), ^{ [self dispose:NO]; });
}
@end
