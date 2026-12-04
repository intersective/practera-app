import { TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular/lazy';
import { FilePreviewComponent } from '../components/file-preview/file-preview.component';
import { FilePreviewService } from './file-preview.service';
import { NotificationsService } from './notifications.service';

describe('FilePreviewService', () => {
  it('opens the shared viewer for a PDF larger than 10 MB', async () => {
    const present = jasmine.createSpy('present').and.resolveTo();
    const notifications = jasmine.createSpyObj('NotificationsService', ['alert']);
    TestBed.configureTestingModule({
      providers: [{ provide: NotificationsService, useValue: notifications }],
    });
    const modal = TestBed.inject(ModalController) as jasmine.SpyObj<ModalController>;
    modal.create.and.resolveTo({ present } as unknown as HTMLIonModalElement);
    const file = {
      url: 'https://files.example.test/brief.pdf',
      name: 'brief.pdf',
      size: 11_000_000,
      mimetype: 'application/pdf',
    };

    await TestBed.inject(FilePreviewService).preview(file);

    expect(modal.create).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      component: FilePreviewComponent,
      componentProps: { url: file.url, file },
    }));
    expect(present).toHaveBeenCalledTimes(1);
  });
});
