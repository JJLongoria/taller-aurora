import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { MAIN_MENU, SECONDARY_MENU, sectionOf } from './header-menu';

@Component({
    selector: 'app-header',
    templateUrl: './header.component.html',
    styleUrls: ['./header.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class HeaderComponent implements OnInit, OnDestroy {

  readonly mainMenu = MAIN_MENU;
  readonly secondaryMenu = SECONDARY_MENU;
  section = '';
  private subscription?: Subscription;

  constructor(private readonly router: Router) { }

  ngOnInit(): void {
    this.section = sectionOf(this.router.url);
    this.subscription = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => this.section = sectionOf(event.urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }
}
