import { ChangeDetectorRef, Component, NgZone, OnInit, ViewChild, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NotificationsService } from '@v3/app/services/notifications.service';
import { BrowserStorageService } from '@v3/app/services/storage.service';
import { ActivityService, Task } from '@v3/services/activity.service';
import { AssessmentService, Assessment, Submission, AssessmentReview } from '@v3/services/assessment.service';
import { UtilsService } from '@v3/app/services/utils.service';
import { BehaviorSubject, delay, filter, firstValueFrom, Subject, Subscription, tap } from 'rxjs';
import { ReviewService } from '@v3/app/services/review.service';
import { AssessmentComponent } from '@v3/app/components/assessment/assessment.component';
import { debounceTime } from 'rxjs/operators';

const SAVE_PROGRESS_TIMEOUT = 10000;

@Component({
  standalone: false,
  selector: 'app-assessment-mobile',
  templateUrl: './assessment-mobile.page.html',
  styleUrls: ['./assessment-mobile.page.scss'],
})
export class AssessmentMobilePage implements OnInit, OnDestroy {
  assessment: Assessment;
  submission: Submission;
  review: AssessmentReview;
  assessmentId: number;
  activityId: number;
  contextId: number;
  submissionId: number;
  action: 'assessment' | 'review';
  fromPage: string; // referral source page
  savingText$: BehaviorSubject<string> = new BehaviorSubject<string>('');
  btnDisabled$: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(false);
  saving: boolean;
  currentTask: Task;

  @ViewChild(AssessmentComponent) assessmentComponent!: AssessmentComponent;
  flashIndicators: { [key: string]: boolean } = {};
  scrollSubject: Subject<null> = new Subject();
  private subscriptions = new Subscription();
  private assessmentDataLoaded = false; // check asmt data loaded

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private assessmentService: AssessmentService,
    private activityService: ActivityService,
    private readonly storageService: BrowserStorageService,
    private notificationsService: NotificationsService,
    private readonly utils: UtilsService,
    private reviewService: ReviewService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
  ) {
    const scrollSub = this.scrollSubject
      .pipe(debounceTime(300))
      .subscribe(() => this.flashHighlight());
    this.subscriptions.add(scrollSub);
  }

  flashHighlight(): void {
    const questionBoxes = this.assessmentComponent.getQuestionBoxes();
    questionBoxes.filter(questionBox => {
      return questionBox.el.classList.contains('flash-highlight');
    }).forEach((questionBox: any) => {
      const rect = questionBox.el.getBoundingClientRect();
      if (!this.flashIndicators[questionBox.el.id] && rect.top >= 0 && rect.bottom <= window.innerHeight) {
        this.flashIndicators[questionBox.el.id] = true;
        this.assessmentComponent.flashBlink(questionBox.el);
      }
    });
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }

  ngOnInit() {
    const paramsSub = this.route.params.subscribe(params => {
      const assessmentId = +params.id;
      this.assessmentId = assessmentId;
      this.action = this.route.snapshot.data.action;
      this.fromPage = this.route.snapshot.data.from;
      if (!this.fromPage) {
        this.fromPage = this.route.snapshot.paramMap.get('from');
      }
      this.activityId = +params.activityId || 0; // during review session, activityId is not required, set to 0
      this.contextId = +params.contextId;
      this.submissionId = +params.submissionId;
      this.assessmentService.getAssessment(assessmentId, this.action, this.activityId, this.contextId, this.submissionId);
      this.assessmentDataLoaded = true;
    });
    this.subscriptions.add(paramsSub);

    const assessmentSub = this.assessmentService.assessment$.
      pipe(
        filter(res => res && this.assessmentDataLoaded), // only proceed if assessment data is loaded
      ).subscribe(res => {
        if (!res) {
          this.goBack();
          return;
        }

        if (res) {
          this.ngZone.run(() => {
            this.assessment = res;
            this.cdr.markForCheck();
          });
          this.utils.setPageTitle(res?.name);
        }
      });
    this.subscriptions.add(assessmentSub);

    const taskSub = this.activityService.currentTask$.subscribe(res => {
      this.ngZone.run(() => { this.currentTask = res; this.cdr.markForCheck(); });
    });
    this.subscriptions.add(taskSub);

    const submissionSub = this.assessmentService.submission$.subscribe(res => {
      this.ngZone.run(() => { this.submission = res; this.cdr.markForCheck(); });
    });
    this.subscriptions.add(submissionSub);

    const reviewSub = this.assessmentService.review$.subscribe(res => {
      this.ngZone.run(() => { this.review = res; this.cdr.markForCheck(); });
    });
    this.subscriptions.add(reviewSub);

    const notificationSub = this.utils.getEvent('notification').subscribe(event => {
      this.reloadPublishedAssessment(event);
    });
    this.subscriptions.add(notificationSub);
  }

  /**
   * The desktop activity page reloads itself on this event. This page is the
   * assessment the learner is looking at on mobile, so reload it the same way.
   */
  private reloadPublishedAssessment(event: any): void {
    const review = event?.meta?.AssessmentReview;
    const publishedId = Number(review?.assessment_id);
    if (event?.type !== 'assessment_review_published' || !publishedId) {
      return;
    }
    if (publishedId !== Number(this.assessmentId)) {
      return;
    }
    this.ngZone.run(() => {
      this.assessmentService.getAssessment(
        this.assessmentId,
        this.action,
        this.activityId,
        this.contextId,
        this.submissionId,
      );
    });
  }

  get restrictedAccess() {
    return this.storageService.singlePageAccess;
  }

  get task() {
    return {
      id: this.assessment.id,
      type: 'Assessment',
      name: this.assessment.name,
      status: ''
    };
  }

  onScroll() {
    this.scrollSubject.next(null);
  }

  goBack() {
    if (this.fromPage === 'reviews') {
      return this.router.navigate(['v3', 'reviews']);
    }
    if (!this.activityId) {
      return this.router.navigate(['v3', 'home']);
    }
    return this.router.navigate(['v3', 'activity-mobile', this.activityId]);
  }

  async saveAssessment(event) {
    if (event.autoSave && this.saving) {
      return;
    }

    this.saving = true;
    this.btnDisabled$.next(true);
    this.savingText$.next('Saving...');

    try {
      let hasSubmission = false;
      const { submission } = await firstValueFrom(this.assessmentService.fetchAssessment(
        event.assessmentId,
        this.action,
        this.activityId,
        event.contextId,
        event.submissionId,
      ));

      if (this.action === 'assessment' && submission.status === 'in progress') {
        const saved = await firstValueFrom(this.assessmentService.submitAssessment(
          event.submissionId,
          event.assessmentId,
          event.contextId,
          event.answers
        ));

        // http 200 but error
        if (saved?.data?.submitAssessment?.success !== true || this.utils.isEmpty(saved)) {
          console.error('Asmt submission error:', saved);
          throw new Error("Error submitting assessment");
        }
      } else if (this.action === 'review' && submission.status === 'pending review') {
        const saved = await firstValueFrom(this.assessmentService.submitReview(
          event.assessmentId,
          this.review.id,
          event.submissionId,
          event.answers
        ));

        // http 200 but error
        if (saved?.data?.submitReview?.success !== true || this.utils.isEmpty(saved)) {
          console.error('Review submission error:', saved);
          throw new Error("Error submitting review.");
        }

        this.reviewService.getReviews();
      } else {
        hasSubmission = true;
      }

      // [CORE-5876] - Fastfeedback is now added for reviewer
      if (this.assessment.pulseCheck === true && event.autoSave === false) {
        await this.assessmentService.pullFastFeedback();
      }

      this.savingText$.next($localize`Last saved ${this.utils.getFormatedCurrentTime()}`);
      if (!event.autoSave) {
        // show toast message
        if (hasSubmission === true) {
          this.notificationsService.assessmentSubmittedToast({ isDuplicated: true });
        } else {
          this.notificationsService.assessmentSubmittedToast({ isReview: this.action === 'review' });
        }

        await this.assessmentService.fetchAssessment(
          this.assessment.id,
          this.action,
          this.activityId,
          this.contextId,
          this.submissionId
        ).toPromise();

        if (this.action === 'assessment') {
          // get the latest activity tasks and refresh the assessment submission data
          this.activityService.getActivity(this.activityId, false, null, () => {
            this.btnDisabled$.next(false);
            this.saving = false;
          });
        } else {
          this.btnDisabled$.next(false);
          this.saving = false;
        }
      } else {
        setTimeout(() => {
          this.btnDisabled$.next(false);
          this.saving = false;
        }, SAVE_PROGRESS_TIMEOUT);
      }
    } catch (err) {
      this.btnDisabled$.next(false);
      this.saving = false;
      this.notificationsService.assessmentSubmittedToast({ isFail: true });
    }
  }

  async readFeedback(submissionId: number) {
    try {
      // Snapshot review rating state before getActivity switches the task context
      const reviewId = this.review?.id;
      const hasReviewRating = this.assessment?.hasReviewRating;
      const savedReview = this.assessmentService.saveFeedbackReviewed(submissionId);
      await firstValueFrom(savedReview.pipe(
        // get the latest activity tasks and navigate to the next task
        // wait for a while for the server to save the "read feedback" status
        tap(() => this.activityService.getActivity(this.activityId, true, this.task)),
        delay(400)
      ));
      await this.reviewRatingPopUp(reviewId, hasReviewRating);
      await firstValueFrom(this.notificationsService.getTodoItems()); // update notifications list

      this.btnDisabled$.next(false);
    } catch (err) {
      this.btnDisabled$.next(false);
      console.error(err);
    }
  }

  nextTask() {
    return this.activityService.getActivity(this.activityId, true, this.task);
  }

  async reviewRatingPopUp(reviewId?: number, hasReviewRating?: boolean): Promise<void> {
    if (this.storageService.getUser().hasReviewRating === false) {
      return;
    }

    const rId = reviewId ?? this.review?.id;
    const ratingFlag = hasReviewRating ?? this.assessment?.hasReviewRating;

    try {
      return await this.notificationsService.popUpReviewRating(
        rId,
        false,
        ratingFlag
      );
    } catch (err) {
      const header = $localize`Can not get review rating information`;
      await this.notificationsService.alert({
        header,
        message: err.msg || JSON.stringify(err)
      });
      throw new Error(err);
    }
  }
}
