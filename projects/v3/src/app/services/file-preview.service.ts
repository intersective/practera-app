import { Injectable } from '@angular/core';
import { ModalController } from '@ionic/angular/lazy';
import { NotificationsService } from '@v3/services/notifications.service';
import { FilePreviewComponent, PreviewFile } from '../components/file-preview/file-preview.component';

@Injectable({
  providedIn: 'root'
})
export class FilePreviewService {

  constructor(
    private modalController: ModalController,
    private notificationsService: NotificationsService,
  ) {}

  // open a file preview modal for given file object
  async preview(file: PreviewFile): Promise<void> {
    const fileUrl = file.url;

    if (!fileUrl) {
      return this.notificationsService.alert({
        subHeader: $localize`Inaccessible file`,
        message: $localize`The file URL is not available.`,
      });
    }

    return this.openModal(fileUrl, file);
  }

  // open preview modal with given url and optional file reference
  async openModal(url: string, file?: PreviewFile): Promise<void> {
    const modal = await this.modalController.create({
      component: FilePreviewComponent,
      componentProps: {
        url,
        file: file || {},
      },
      cssClass: 'file-preview-modal',
    });
    return await modal.present();
  }
}
