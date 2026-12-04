import { CUSTOM_ELEMENTS_SCHEMA, ElementRef } from '@angular/core';
import { waitForAsync, ComponentFixture, TestBed, tick, fakeAsync } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ChatRoomComponent } from './chat-room.component';
import { ChannelMembers, ChatService, Message } from '@v3/services/chat.service';
import { of, Subject } from 'rxjs';
import { NotificationsService } from '@v3/services/notifications.service';
import { BrowserStorageService } from '@v3/services/storage.service';
import { UtilsService } from '@v3/services/utils.service';
import { PusherService } from '@v3/services/pusher.service';
import { ModalService } from '@v3/services/modal.service';
import { MockRouter } from '@testingv3/mocked.service';
import { Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { IonContent, ModalController, PopoverController } from '@ionic/angular/lazy';
import { TestUtils } from '@testingv3/utils';
import { mockMembers } from '@testingv3/fixtures';
import { UppyUploaderService } from '../../../components/uppy-uploader/uppy-uploader.service';
import { FilePreviewComponent } from '../../../components/file-preview/file-preview.component';

export class MockElementRef extends ElementRef {
  constructor() { super(null); }
  declare nativeElement: {};
}

describe('ChatRoomComponent', () => {
  let component: ChatRoomComponent;
  let fixture: ComponentFixture<ChatRoomComponent>;
  let chatServiceSpy: jasmine.SpyObj<ChatService>;
  let utils: UtilsService;
  let storageSpy: jasmine.SpyObj<BrowserStorageService>;
  let pusherSpy: jasmine.SpyObj<PusherService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let routeStub: Partial<ActivatedRoute>;
  let MockIoncontent: IonContent;
  const modalSpy = jasmine.createSpyObj('Modal', ['present', 'onDidDismiss']);
  modalSpy.onDidDismiss.and.returnValue(new Promise(() => { }));
  let modalCtrlSpy = jasmine.createSpyObj('ModalController', ['create', 'dismiss']);

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, HttpClientTestingModule],
      declarations: [ChatRoomComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        {
          provide: UtilsService,
          useClass: TestUtils,
        },
        {
          provide: ElementRef,
          useClass: MockElementRef
        },
        {
          provide: IonContent,
          useValue: {
            scrollToBottom: jasmine.createSpy('scrollToBottom'),
            ionScrollEnd: new Subject(),
          }
        },
        {
          provide: ChatService,
          useValue: jasmine.createSpyObj('ChatService', {
            'getChatMembers': of({ data: { channelMembers: [] } }),
            'getMessageList': of({ messages: [], cursor: null }),
            'postNewMessage': of(true),
            'markMessagesAsSeen': of(true),
            'postAttachmentMessage': of(true),
            'deleteChatMessage': of(true),
            'editChatMessage': of(true),
          }),
        },
        {
          provide: BrowserStorageService,
          useValue: jasmine.createSpyObj('BrowserStorageService', ['getCurrentChatChannel', 'getUser'])
        },
        {
          provide: PusherService,
          useValue: jasmine.createSpyObj('PusherService', ['triggerSendMessage', 'triggerTyping', 'triggerDeleteMessage', 'triggerEditMessage'])
        },
        {
          provide: NotificationsService,
          useValue: jasmine.createSpyObj('NotificationsService', ['alert', 'presentToast', 'loading', 'dismiss'])
        },
        {
          provide: ModalService,
          useValue: jasmine.createSpyObj('ModalService', ['addModal', 'openUppyModal'])
        },
        {
          provide: PopoverController,
          useValue: jasmine.createSpyObj('PopoverController', ['create', 'dismiss'])
        },
        {
          provide: Router,
          useClass: MockRouter,
          /*useValue: {
            navigate: jasmine.createSpy('navigate'),
            events: of()
          }*/
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 1 })
            },
            params: of(true),
          }
        },
        {
          provide: ModalController,
          useValue: modalCtrlSpy
        },
      ]
    })
      .compileComponents();
  }));

  beforeEach(() => {
    // override ngAfterViewInit before creating component to prevent ionScrollEnd error
    spyOn(ChatRoomComponent.prototype, 'ngAfterViewInit').and.callFake(() => {});
    fixture = TestBed.createComponent(ChatRoomComponent);
    component = fixture.componentInstance;
    routeStub = TestBed.inject(ActivatedRoute);
    routerSpy = TestBed.inject(Router) as jasmine.SpyObj<Router>;
    chatServiceSpy = TestBed.inject(ChatService) as jasmine.SpyObj<ChatService>;
    utils = TestBed.inject(UtilsService) as jasmine.SpyObj<UtilsService>;
    storageSpy = TestBed.inject(BrowserStorageService) as jasmine.SpyObj<BrowserStorageService>;
    pusherSpy = TestBed.inject(PusherService) as jasmine.SpyObj<PusherService>;
    MockIoncontent = TestBed.inject(IonContent) as jasmine.SpyObj<IonContent>;
    modalCtrlSpy = TestBed.inject(ModalController);
    modalCtrlSpy.create.and.returnValue(Promise.resolve(modalSpy));
    // assign content for tests that need it
    component.content = MockIoncontent;
    fixture.detectChanges();
  });

  const mockChatMessages = {
    cursor: '32as4d654asd',
    messages: [
      {
        uuid: '5d71c830',
        senderUuid: '8bee29d0-bf45',
        isSender: false,
        message: '1',
        file: null,
        created: '2020-08-28 05:45:52',
        sentAt: '2020-08-28 05:45:52',
        sender: {
          id: 1,
          uuid: '8bee29d0-bf45',
          name: 'Test User 1',
          email: 'test1@example.com'
        },
        scheduled: null
      },
      {
        uuid: '0403b4d9',
        senderUuid: '8bee29d0-bf45',
        isSender: false,
        message: '2',
        file: null,
        created: '2020-08-28 05:45:50',
        sentAt: '2020-08-28 05:45:50',
        sender: {
          id: 1,
          uuid: '8bee29d0-bf45',
          name: 'Test User 1',
          email: 'test1@example.com'
        },
        scheduled: null
      }
    ]
  };

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('when testing ngOnInit()', () => {
    it('should call with correct data', () => {
      component.chatChannel = {
        uuid: '35326928',
        name: 'Team 1',
        avatar: 'https://sandbox.practera.com/img/team-white.png',
        pusherChannel: 'sdb746-93r7dc-5f44eb4f',
        isAnnouncement: false,
        isDirectMessage: false,
        readonly: false,
        roles: [
          'participant',
          'coordinator',
          'admin'
        ],
        unreadMessageCount: 0,
        lastMessage: null,
        lastMessageCreated: null,
        canEdit: false
      };
      component.loadingChatMessages = false;
      chatServiceSpy.getMessageList.and.returnValue(of(mockChatMessages));
      chatServiceSpy.getChatMembers.and.returnValue(of(mockMembers));
      chatServiceSpy.markMessagesAsSeen.and.returnValue(of({}));
      expect(chatServiceSpy.getMessageList.calls.count()).toBe(1);
      expect(chatServiceSpy.getChatMembers.calls.count()).toBe(1);
    });

    it('should stop loading if no response got', () => {
      component.chatChannel = {
        uuid: '35326928',
        name: 'Team 1',
        avatar: 'https://sandbox.practera.com/img/team-white.png',
        pusherChannel: 'sdb746-93r7dc-5f44eb4f',
        isAnnouncement: false,
        isDirectMessage: false,
        readonly: false,
        roles: [
          'participant',
          'coordinator',
          'admin'
        ],
        unreadMessageCount: 0,
        lastMessage: null,
        lastMessageCreated: null,
        canEdit: false
      };
      component.loadingChatMessages = false;
      chatServiceSpy.getMessageList.and.returnValue(of(null));
      chatServiceSpy.getChatMembers.and.returnValue(of(mockMembers));
      chatServiceSpy.markMessagesAsSeen.and.returnValue(of({}));
      expect(chatServiceSpy.getMessageList.calls.count()).toBe(1);
      expect(component.messagePageCursor).toEqual('');
      expect(component.loadingChatMessages).toEqual(false);
    });

    it('should stop loading if no messages got', () => {
      component.chatChannel = {
        uuid: '35326928',
        name: 'Team 1',
        avatar: 'https://sandbox.practera.com/img/team-white.png',
        pusherChannel: 'sdb746-93r7dc-5f44eb4f',
        isAnnouncement: false,
        isDirectMessage: false,
        readonly: false,
        roles: [
          'participant',
          'coordinator',
          'admin'
        ],
        unreadMessageCount: 0,
        lastMessage: null,
        lastMessageCreated: null,
        canEdit: false
      };
      component.loadingChatMessages = false;
      chatServiceSpy.getMessageList.and.returnValue(of({
        cursor: '32as4d654asd',
        messages: []
      }));
      chatServiceSpy.getChatMembers.and.returnValue(of(mockMembers));
      chatServiceSpy.markMessagesAsSeen.and.returnValue(of({}));
      expect(chatServiceSpy.getMessageList.calls.count()).toBe(1);
      expect(component.messagePageCursor).toEqual('');
      expect(component.loadingChatMessages).toEqual(false);
    });
  });

  describe('getMessageFromEvent()', () => {
    it('should call with correct data', fakeAsync(() => {
      const pusherData = {
        uuid: '5d71c830',
        isSender: false,
        message: '1',
        file: null,
        created: '2020-08-28 05:45:52',
        channelUuid: 'c43vwsvc',
        senderUuid: '8bee29d0-bf45',
        senderName: 'user01',
        senderRole: 'participants',
        senderAvatar: 'http://www.example.com/image.png',
        sender: undefined,
        scheduled: undefined,
        sentAt: undefined
      };
      const receivedMessage = component.getMessageFromEvent(pusherData);
      tick();
      expect(receivedMessage).toEqual({
        uuid: pusherData.uuid,
        sender: undefined,
        senderName: pusherData.senderName,
        senderRole: pusherData.senderRole,
        senderAvatar: pusherData.senderAvatar,
        isSender: false,
        message: pusherData.message,
        created: pusherData.created,
        file: pusherData.file,
        channelUuid: pusherData.channelUuid,
        senderUuid: '8bee29d0-bf45',
        sentAt: undefined,
        scheduled: undefined
      });
    }));
  });

  describe('when testing sendMessage()', () => {
    it('should call correctly', () => {
      component.typingMessage = 'testing message';
      component.channelUuid = '05';
      const saveMessageRes = {
        uuid: '0403b4d9',
        isSender: false,
        message: '2',
        file: null,
        created: '2020-08-28 05:45:50',
        senderUuid: '8bee29d0-bf45',
        senderName: 'user01',
        senderRole: 'participants',
        senderAvatar: 'http://www.example.com/image.png',
        sender: {
          id: 1,
          uuid: '8bee29d0-bf45',
          name: 'user01',
          role: 'participants',
          avatar: 'http://www.example.com/image.png',
          email: 'test@example.com'
        },
        channelUuid: 'c43vwsvc',
        sentAt: undefined,
        scheduled: undefined,
      };
      chatServiceSpy.postNewMessage.and.returnValue(of(saveMessageRes));
      chatServiceSpy.getMessageList.and.returnValue(of(mockChatMessages));
      pusherSpy.triggerSendMessage.and.returnValue();
      component.messageList = mockChatMessages.messages;
      spyOn(component.element.nativeElement, 'querySelector').and.returnValue(
        document.createElement('textarea')
      );
      component.sendMessage();
      expect(component.messageList[2]).toEqual({
        uuid: saveMessageRes.uuid,
        sender: saveMessageRes.sender,
        isSender: saveMessageRes.isSender,
        message: saveMessageRes.message,
        created: saveMessageRes.created,
        file: saveMessageRes.file,
        scheduled: undefined,
        senderUuid: saveMessageRes.senderUuid,
        senderName: saveMessageRes.senderName,
        senderRole: saveMessageRes.senderRole,
        senderAvatar: saveMessageRes.senderAvatar,
        sentAt: undefined,
      });
    });

    it('should broadcast the signed attachment returned by the message API', () => {
      const uploadedAttachment = {
        bucket: 'chat',
        path: '/uploads/image.png',
        name: 'image.png',
        url: 'https://file.example.com/files/chat/image.png',
        extension: 'png',
        type: 'image/png',
        size: 1024,
        preview: 'https://file.example.com/files/chat/image.png',
      };
      const signedFile = {
        name: 'image.png',
        type: 'image/png',
        url: 'https://file.example.com/files/chat/image.png?Signature=signed',
      };
      const saveMessageRes = {
        uuid: 'attachment-message-uuid',
        isSender: true,
        message: '',
        file: signedFile,
        created: '2026-08-12 09:30:00',
        sentAt: '2026-08-12 09:30:00',
        senderUuid: 'sender-uuid',
        senderName: 'Sender',
        senderRole: 'participant',
        senderAvatar: null,
        sender: {
          uuid: 'sender-uuid',
          name: 'Sender',
          role: 'participant',
          avatar: null,
        },
      };

      component.channelUuid = 'channel-uuid';
      component.chatChannel.pusherChannel = 'private-chat-channel';
      component.messagePageCursor = 'existing-cursor';
      component.selectedAttachments = [uploadedAttachment];
      chatServiceSpy.postNewMessage.and.returnValue(of(saveMessageRes));
      pusherSpy.triggerSendMessage.calls.reset();

      component.sendMessage();

      expect(pusherSpy.triggerSendMessage).toHaveBeenCalledTimes(1);
      expect(pusherSpy.triggerSendMessage).toHaveBeenCalledWith(
        'private-chat-channel',
        jasmine.objectContaining({
          uuid: saveMessageRes.uuid,
          file: signedFile,
        })
      );
      expect(pusherSpy.triggerSendMessage.calls.mostRecent().args[1].file)
        .not.toBe(uploadedAttachment);
    });
  });

  describe('when testing addAttachment()', () => {
    it('should preview the CDN URL while retaining the canonical message URL', () => {
      const upload = {
        name: 'cyberpunk.png',
        url: 'https://cdn.example.com/files/chat/cyberpunk.png',
        cdnUrl: 'https://cdn.example.com/files/chat/cyberpunk.png',
        directUrl: 'https://uploads.example.com/chat/cyberpunk.png?token=direct',
        extension: 'png',
        type: 'image/png',
        size: 1024,
        bucket: 'chat',
        path: '/uploads/cyberpunk.png',
        tus: {
          uploadUrl: 'https://uploads.example.com/tus/cyberpunk.png',
        },
      } as any;

      component.addAttachment(upload);

      expect(component.selectedAttachments[0]).toEqual(
        jasmine.objectContaining({
          url: upload.url,
          preview: upload.cdnUrl,
        })
      );
    });

    it('should refresh the composer as soon as the uploader closes', async () => {
      const upload = {
        name: 'cyberpunk.png',
        url: 'https://cdn.example.com/files/chat/cyberpunk.png',
        cdnUrl: 'https://cdn.example.com/files/chat/cyberpunk.png',
        type: 'image/png',
        size: 1024,
        bucket: 'chat',
        path: '/uploads/cyberpunk.png',
      } as any;
      const uppy = TestBed.inject(UppyUploaderService);
      spyOn(uppy, 'open').and.returnValue(Promise.resolve({
        onDidDismiss: () => Promise.resolve({ data: upload }),
      } as any));
      spyOn(component['ngZone'], 'run').and.callThrough();
      spyOn(component['cdr'], 'markForCheck');

      await component.attachmentSelectPopover(null);

      expect(component['ngZone'].run).toHaveBeenCalled();
      expect(component['cdr'].markForCheck).toHaveBeenCalled();
      expect(component.selectedAttachments[0].preview).toBe(upload.cdnUrl);
    });
  });

  describe('when testing getAvatarClass()', () => {
    it('should return empty string as response', () => {
      component.messageList = mockChatMessages.messages;
      spyOn(component, 'checkToShowMessageTime').and.returnValue(true);
      const message = {
        uuid: '5d71c830',
        senderUuid: '8bee29d0-bf45',
        isSender: false,
        message: '1',
        file: null,
        created: '2020-08-28 05:45:52'
      };
      const isLast = component.getAvatarClass(message);
      expect(isLast).toEqual('');
    });
  });

  describe('when testing getClassForMessageBubble()', () => {
    it(`should return 'send-messages' string to send message`, () => {
      const message = {
        uuid: '5d71c830',
        senderUuid: '8bee29d0-bf45',
        isSender: true,
        message: '1',
        file: null,
        created: '2020-08-28 05:45:52'
      };
      const isLast = component.getClassForMessageBubble(message);
      expect(isLast).toEqual('send-messages');
    });
    it(`should return 'received-messages' string to received message`, () => {
      const message = {
        uuid: '5d71c830',
        senderUuid: '8bee29d0-bf45',
        isSender: false,
        message: '1',
        file: null,
        created: '2020-08-28 05:45:52'
      };
      const isLast = component.getClassForMessageBubble(message);
      expect(isLast).toEqual('received-messages');
    });
  });

  describe('when testing checkToShowMessageTime()', () => {
    it(`should return 'send-messages' string to send message`, () => {
      const message = {
        uuid: '0403b4d9',
        senderUuid: '8bee29d0-bf45',
        isSender: false,
        message: '2',
        file: null,
        created: '2020-08-28 05:45:50'
      };
      component.messageList = mockChatMessages.messages;
      const isLast = component.checkToShowMessageTime(message);
      expect(isLast).toEqual(false);
    });
  });

  describe('when testing typing()', () => {
    it(`should trigger Typing of pusher service with correst channel name`, () => {
      utils.isEmpty = jasmine.createSpy('isEmpty').and.returnValue(true);
      component.chatChannel.pusherChannel = '123';
      pusherSpy.triggerTyping.and.returnValue();
      component.typing();
      expect(pusherSpy.triggerTyping.calls.count()).toBe(1);
      expect(pusherSpy.triggerTyping.calls.first().args[0]).toEqual('123');
    });
  });

  describe('when testing preview()', () => {
    beforeEach(() => {
      modalCtrlSpy.create.calls.reset();
    });

    const sentAttachments = [
      { name: 'Project brief.pdf', type: 'application/pdf', selector: '.general-attachment' },
      { name: 'Legacy brief.pdf', type: '', selector: '.general-attachment' },
      { name: 'Demo.webm', type: 'video/webm', selector: '[id^="message-content-file-"]' },
      { name: 'Project brief.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', selector: '.general-attachment' },
      { name: 'Source files.zip', type: 'application/zip', selector: '.general-attachment' },
    ];

    sentAttachments.forEach(({ name, type, selector }) => {
      it(`opens the shared modal when the learner selects the sent attachment ${name}`, () => {
        const file = { name, type, url: 'https://files.example.test/signed-object' };
        component.messageList = [{ ...mockChatMessages.messages[0], isSender: true, message: '', file } as Message];
        fixture.changeDetectorRef.markForCheck();
        fixture.detectChanges(false);

        const card = fixture.nativeElement.querySelector(selector) as HTMLElement | null;
        expect(card).withContext('the sent attachment has a preview action').not.toBeNull();
        card?.click();

        expect(modalCtrlSpy.create).toHaveBeenCalledOnceWith(jasmine.objectContaining({
          component: FilePreviewComponent,
          componentProps: jasmine.objectContaining({
            url: file.url,
            file: jasmine.objectContaining({ name, mimetype: type, allowOfficeViewer: false }),
          }),
        }));
      });
    });

    it('opens the PDF viewer with the file selected for the draft message', async () => {
      const pdf = new File(['%PDF-1.4'], 'Project brief.PDF', { type: 'application/octet-stream' });
      const url = 'https://cdn.example.com/files/chat/brief-object';
      component.addAttachment({
        name: pdf.name,
        type: pdf.type,
        extension: 'PDF',
        size: pdf.size,
        data: pdf,
        url,
        cdnUrl: url,
        directUrl: 'https://uploads.example.com/uploads/brief',
        bucket: 'chat',
        path: 'files/chat/brief-object',
      } as any);

      await component.preview(component.selectedAttachments[0]);

      expect(modalCtrlSpy.create).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        component: FilePreviewComponent,
        componentProps: jasmine.objectContaining({
          file: jasmine.objectContaining({ name: 'Project brief.PDF', localPdf: pdf }),
        }),
      }));
    });

    it('opens the shared file preview for an attachment without a mimetype', async () => {
      const file = {
        filename: 'unnamed.jpg',
        mimetype: null,
        url: 'https://files.example.test/X8Cj0Y4QS2AmDUZX6LSq',
        status: 'Stored'
      };
      await component.preview(file);
      expect(modalCtrlSpy.create).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        component: FilePreviewComponent,
        cssClass: 'file-preview-modal',
        componentProps: jasmine.objectContaining({
          url: file.url,
          file: jasmine.objectContaining({ name: 'unnamed.jpg', url: file.url }),
        }),
      }));
    });

    it('opens the shared file preview for an attachment with a mimetype', async () => {
      const file = {
        filename: 'unnamed.jpg',
        mimetype: 'image/jpeg',
        url: 'https://files.example.test/X8Cj0Y4QS2AmDUZX6LSq',
        status: 'Stored'
      };
      await component.preview(file);
      expect(modalCtrlSpy.create).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        component: FilePreviewComponent,
        cssClass: 'file-preview-modal',
        componentProps: jasmine.objectContaining({
          url: file.url,
          file: jasmine.objectContaining({ mimetype: 'image/jpeg' }),
        }),
      }));
    });

    it('previews a draft attachment from its immediate URL', async () => {
      const preview = 'https://uploads.example.com/chat/image.png?token=direct';
      await component.preview({
        name: 'image.png',
        type: 'image/png',
        url: 'https://cdn.example.com/chat/image.png',
        preview,
      });
      expect(modalCtrlSpy.create).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        component: FilePreviewComponent,
        componentProps: jasmine.objectContaining({
          url: preview,
          file: jasmine.objectContaining({ mimetype: 'image/png', url: preview }),
        }),
      }));
    });
  });

  describe('when testing getTypeByMime()', () => {
    it(`should return 'File' if mimetype not found`, () => {
      const fileType = component.getTypeByMime(null);
      expect(fileType).toEqual('File');
    });
    it(`should return 'Zip' if mimetype contains compressed type`, () => {
      const fileType = component.getTypeByMime('application/x-compressed');
      expect(fileType).toEqual('Zip');
    });
    it(`should return 'Audio' if mimetype contains audio type`, () => {
      const fileType = component.getTypeByMime('audio/mp3');
      expect(fileType).toEqual('Audio');
    });
    it(`should return 'Image' if mimetype contains image type`, () => {
      const fileType = component.getTypeByMime('image/png');
      expect(fileType).toEqual('Image');
    });
    it(`should return 'Text' if mimetype contains text type`, () => {
      const fileType = component.getTypeByMime('text/Text');
      expect(fileType).toEqual('Text');
    });
    it(`should return 'Video' if mimetype contains viode type`, () => {
      const fileType = component.getTypeByMime('video/mp4');
      expect(fileType).toEqual('Video');
    });
    it(`should return 'PDF' if mimetype contains pdf type`, () => {
      const fileType = component.getTypeByMime('application/pdf');
      expect(fileType).toEqual('PDF');
    });
    it(`should return 'Word' if mimetype contains word type`, () => {
      const fileType = component.getTypeByMime('application/msword');
      expect(fileType).toEqual('Word');
    });
    it(`should return 'Excel' if mimetype contains excel type`, () => {
      const fileType = component.getTypeByMime('application/excel');
      expect(fileType).toEqual('Excel');
    });
    it(`should return 'Powerpoint' if mimetype contains powerpoint type`, () => {
      const fileType = component.getTypeByMime('application/mspowerpoint');
      expect(fileType).toEqual('Powerpoint');
    });
  });

  describe('when testing getIconByMime()', () => {
    it(`should return 'document' if mimetype not found`, () => {
      const fileType = component.getIconByMime(null);
      expect(fileType).toEqual('document');
    });
    it(`should return 'document' if mimetype contains compressed type`, () => {
      const fileType = component.getIconByMime('application/x-compressed');
      expect(fileType).toEqual('document');
    });
    it(`should return 'volume-mute' if mimetype contains audio type`, () => {
      const fileType = component.getIconByMime('audio/mp3');
      expect(fileType).toEqual('volume-mute');
    });
    it(`should return 'photos' if mimetype contains image type`, () => {
      const fileType = component.getIconByMime('image/png');
      expect(fileType).toEqual('photos');
    });
    it(`should return 'clipboard-outline' if mimetype contains text type`, () => {
      const fileType = component.getIconByMime('text/Text');
      expect(fileType).toEqual('clipboard-outline');
    });
    it(`should return 'videocam' if mimetype contains viode type`, () => {
      const fileType = component.getIconByMime('video/mp4');
      expect(fileType).toEqual('videocam');
    });
    it(`should return 'document' if mimetype contains pdf type`, () => {
      const fileType = component.getIconByMime('application/pdf');
      expect(fileType).toEqual('document');
    });
    it(`should return 'document' if mimetype contains word type`, () => {
      const fileType = component.getIconByMime('application/msword');
      expect(fileType).toEqual('document');
    });
    it(`should return 'document' if mimetype contains excel type`, () => {
      const fileType = component.getIconByMime('application/excel');
      expect(fileType).toEqual('document');
    });
    it(`should return 'document' if mimetype contains powerpoint type`, () => {
      const fileType = component.getIconByMime('application/mspowerpoint');
      expect(fileType).toEqual('document');
    });
  });

  describe('when testing openChatInfo()', () => {
    it(`should call modal controller if app in mobile view`, async () => {
      modalCtrlSpy.create.calls.reset();
      component.isMobile = true;
      await component.openChatInfo();
      expect(modalCtrlSpy.create.calls.count()).toBe(1);
    });
  });

  describe('when testing back()', () => {
    it(`should navigate to 'chat' page`, () => {
      component.back();
      expect(routerSpy.navigate).toHaveBeenCalledWith(['v3', 'messages']);
    });
  });

  describe('when testing loadMoreMessages()', () => {
    it(`should call loadMessages if scroll position in 0`, () => {
      component.chatChannel = {
        uuid: '35326928',
        name: 'Team 1',
        avatar: 'https://sandbox.practera.com/img/team-white.png',
        pusherChannel: 'sdb746-93r7dc-5f44eb4f',
        isAnnouncement: false,
        isDirectMessage: false,
        readonly: false,
        roles: [
          'participant',
          'coordinator',
          'admin'
        ],
        unreadMessageCount: 0,
        lastMessage: null,
        lastMessageCreated: null,
        canEdit: false
      };

      // ngOnInit
      expect(chatServiceSpy.getMessageList.calls.count()).toBe(1);

      component.loadingChatMessages = false;
      chatServiceSpy.getMessageList.and.returnValue(of(mockChatMessages));
      chatServiceSpy.getChatMembers.and.returnValue(of(mockMembers));
      chatServiceSpy.markMessagesAsSeen.and.returnValue(of({}));

      // loadMoreMessages (1st)
      component['_loadMessages']();
      expect(chatServiceSpy.getMessageList.calls.count()).toBe(2);

      // loadMoreMessages (2nd)
      component['_loadMessages']();
      expect(chatServiceSpy.getMessageList.calls.count()).toBe(3);

      // loadMoreMessages (3rd)
      component['_loadMessages']();
      expect(chatServiceSpy.getMessageList.calls.count()).toBe(4);
    });
  });

  describe('when testing isLastMessage()', () => {
    it(`should assign correct value for 'noAvatar' variable`, () => {
      component.messageList = mockChatMessages.messages as Message[];
      component.isLastMessage(mockChatMessages.messages[1]);
      expect(component.messageList[1].noAvatar).toEqual(false);
    });
  });

  describe('when testing hasEditableText()', () => {
    it('should return true for a message with text content', () => {
      const message: any = { uuid: '1', message: '<p>hello</p>' };
      expect(component.hasEditableText(message)).toBeTrue();
    });

    it('should return false for a message with empty text', () => {
      const message: any = { uuid: '1', message: '' };
      expect(component.hasEditableText(message)).toBeFalse();
    });

    it('should return false for a message with null text', () => {
      const message: any = { uuid: '1', message: null };
      expect(component.hasEditableText(message)).toBeFalse();
    });

    it('should return false for a message with only empty html tags', () => {
      (utils as any).isQuillContentEmpty.and.returnValue(true);
      const message: any = { uuid: '1', message: '<p></p>' };
      expect(component.hasEditableText(message)).toBeFalse();
    });
  });

  describe('when testing removeMessageFromList()', () => {
    beforeEach(() => {
      component.messageList = [
        { uuid: 'msg-1', isSender: true, message: 'a', file: null, created: '', scheduled: '', sentAt: '' } as any,
        { uuid: 'msg-2', isSender: true, message: 'b', file: null, created: '', scheduled: '', sentAt: '' } as any,
        { uuid: 'msg-3', isSender: false, message: 'c', file: null, created: '', scheduled: '', sentAt: '' } as any,
      ];
      component.chatChannel = {
        uuid: 'ch-1', name: 'Team 1', avatar: '', pusherChannel: 'pusher-ch',
        isAnnouncement: false, isDirectMessage: false, readonly: false,
        roles: [], unreadMessageCount: 0, lastMessage: '', lastMessageCreated: '', canEdit: false,
      };
      component.channelUuid = 'ch-1';
    });

    it('should remove the message from the list and trigger pusher', () => {
      pusherSpy.triggerDeleteMessage.and.returnValue();
      component.removeMessageFromList('msg-2');
      expect(component.messageList.length).toBe(2);
      expect(component.messageList.find(m => m.uuid === 'msg-2')).toBeUndefined();
      expect(pusherSpy.triggerDeleteMessage).toHaveBeenCalledWith('pusher-ch', {
        channelUuid: 'ch-1',
        uuid: 'msg-2',
      });
    });

    it('should do nothing if message uuid not found', () => {
      component.removeMessageFromList('non-existent');
      expect(component.messageList.length).toBe(3);
      expect(pusherSpy.triggerDeleteMessage).not.toHaveBeenCalled();
    });
  });

  describe('when testing deleteMessage()', () => {
    let notificationsService: any;

    beforeEach(() => {
      notificationsService = TestBed.inject(NotificationsService);
      component.chatChannel = {
        uuid: 'ch-1', name: 'Team 1', avatar: '', pusherChannel: 'pusher-ch',
        isAnnouncement: false, isDirectMessage: false, readonly: false,
        roles: [], unreadMessageCount: 0, lastMessage: '', lastMessageCreated: '', canEdit: false,
      };
      component.channelUuid = 'ch-1';
      component.messageList = [
        { uuid: 'msg-1', isSender: true, message: 'a', file: null, created: '', scheduled: '', sentAt: '' } as any,
      ];
    });

    it('should call notificationsService.alert for confirmation', () => {
      component.deleteMessage('msg-1');
      expect(notificationsService.alert).toHaveBeenCalled();
    });
  });

  describe('when testing openEditMessagePopup()', () => {
    it('should create a modal with the correct message', async () => {
      component.messageList = [
        { uuid: 'msg-1', isSender: true, message: '<p>hello</p>', file: null, created: '2025-01-01', scheduled: '', sentAt: '2025-01-01', senderUuid: 'u1', senderName: 'user', senderRole: 'participant', senderAvatar: '' } as any,
      ];
      component.chatChannel = {
        uuid: 'ch-1', name: 'Team 1', avatar: '', pusherChannel: 'pusher-ch',
        isAnnouncement: false, isDirectMessage: false, readonly: false,
        roles: [], unreadMessageCount: 0, lastMessage: '', lastMessageCreated: '', canEdit: false,
      };
      component.channelUuid = 'ch-1';

      const dismissPromise = new Promise<any>(resolve => resolve({ data: { updateSuccess: false } }));
      const mockModal = {
        present: jasmine.createSpy('present').and.returnValue(Promise.resolve()),
        onWillDismiss: jasmine.createSpy('onWillDismiss').and.returnValue(dismissPromise),
      };
      modalCtrlSpy.create.and.returnValue(Promise.resolve(mockModal as any));

      await component.openEditMessagePopup(component.messageList[0]);

      expect(modalCtrlSpy.create).toHaveBeenCalled();
      expect(mockModal.present).toHaveBeenCalled();
    });
  });

  it('labels the created editable root rather than a message preview', () => {
    const preview = document.createElement('div');
    preview.className = 'ql-editor';
    fixture.nativeElement.prepend(preview);
    const root = document.createElement('div');
    root.contentEditable = 'true';
    (component.labelMessageEditor as any)({ root });
    expect(root.getAttribute('role')).toBe('textbox');
    expect(root.getAttribute('aria-multiline')).toBe('true');
    expect(root.getAttribute('aria-label')).toBe('Enter your message');
    expect(preview.hasAttribute('role')).toBeFalse();
  });
});
