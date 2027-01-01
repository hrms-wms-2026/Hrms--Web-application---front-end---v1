import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { loadResource } from './load-resource';

function create(first: string | undefined) {
  const params = signal(first);
  const answers: { params: string; answer: Subject<string> }[] = [];
  const resource = TestBed.runInInjectionContext(() =>
    loadResource({
      params,
      stream: ({ params: asked }) => {
        const answer = new Subject<string>();
        answers.push({ params: asked, answer });
        return answer;
      },
    }),
  );
  TestBed.tick();
  return { params, answers, resource };
}

describe('loadResource', () => {
  it('loads nothing until there is something to ask for', () => {
    const { params, answers, resource } = create(undefined);
    expect(answers).toHaveLength(0);
    expect(resource.isLoading()).toBe(false);
    params.set('a');
    TestBed.tick();
    expect(resource.isLoading()).toBe(true);
    answers[0].answer.next('A');
    expect([resource.hasValue(), resource.value(), resource.isLoading()]).toEqual([
      true,
      'A',
      false,
    ]);
  });

  it('drops the late answer to an older question', () => {
    const { params, answers, resource } = create('a');
    params.set('b');
    TestBed.tick();
    answers[1].answer.next('B');
    answers[0].answer.next('A');
    expect(resource.value()).toBe('B');
  });

  it('keeps the answer while it reloads, but not for another question', () => {
    const { params, answers, resource } = create('a');
    answers[0].answer.next('A');
    resource.reload();
    TestBed.tick();
    expect([resource.value(), resource.isLoading()]).toEqual(['A', true]);
    params.set('b');
    TestBed.tick();
    expect(resource.hasValue()).toBe(false);
  });

  it('reports an error until the next attempt', () => {
    const { answers, resource } = create('a');
    answers[0].answer.error('down');
    expect([resource.error(), resource.isLoading()]).toEqual(['down', false]);
    resource.reload();
    TestBed.tick();
    expect(resource.error()).toBeUndefined();
  });
});
