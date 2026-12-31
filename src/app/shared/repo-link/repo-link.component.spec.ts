import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { RepoLinkComponent } from './repo-link.component';

describe('RepoLinkComponent', () => {
  it('deve renderizar o link discreto do repositório com aria-hidden e sem texto no DOM', () => {
    // Arrange
    TestBed.configureTestingModule({
      imports: [RepoLinkComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(RepoLinkComponent);

    // Act
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('#repo-link') as HTMLAnchorElement;

    // Assert
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toBe('https://github.com/diasgarcia/audile');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('aria-hidden')).toBe('true');
    expect(link.textContent?.trim()).toBe('');
    expect(link.querySelector('svg')).not.toBeNull();
  });
});
