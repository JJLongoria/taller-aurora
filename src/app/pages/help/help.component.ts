import { Component, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { currentHelpTopic, HELP_TOPICS, helpGroups, HelpTopic } from './help-topics';

@Component({
    selector: 'app-help',
    templateUrl: './help.component.html',
    styleUrls: ['./help.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class HelpComponent implements OnDestroy {

  readonly groups = helpGroups();
  previous?: HelpTopic;
  next?: HelpTopic;

  private subscription: Subscription;

  constructor(private router: Router) {
    this.update();
    this.subscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.update());
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  private update() {
    const current = currentHelpTopic(this.router.url);
    const index = current ? HELP_TOPICS.indexOf(current) : -1;
    this.previous = index > 0 ? HELP_TOPICS[index - 1] : undefined;
    this.next = index >= 0 ? HELP_TOPICS[index + 1] : undefined;
  }

}
